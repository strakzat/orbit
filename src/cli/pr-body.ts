import type { FeedbackItem } from "./types";

export interface ProcessedEntry {
  item: FeedbackItem;
  shortSha: string;
  /** `Kanttekening: ...` notes the bot left in this point's commit. */
  notes: string[];
  /** What the client reads once it is merged. */
  reply?: string;
}

export interface NotProcessedEntry {
  item: FeedbackItem;
  reason: string;
}

export interface RenderInput {
  project: string;
  date: string;
  base: string;
  /** Who does the work and writes the replies: "Claude". */
  agent: string;
  processed: ProcessedEntry[];
  notProcessed: NotProcessedEntry[];
}

export const DEFAULT_AGENT = "Claude";

const NOTION_ID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[0-9a-f]{32}/;
const CHECKLIST_LINE_RE = new RegExp(
  `^- \\[( |x)\\] \`(${NOTION_ID_RE.source})\``,
  "i"
);

const REPLY_END = "<!-- /orbit-reply -->";

/**
 * Anyone can post feedback, and `sync` reads this body back: their words stay on the line they are
 * put on, and are never markup.
 */
function inline(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/</g, "&lt;");
}

function truncate(text: string, max = 120): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return inline(clean.length > max ? clean.slice(0, max - 1) + "…" : clean);
}

function meta(item: FeedbackItem): string {
  return [item.pagina, item.component]
    .filter(Boolean)
    .map((s) => `\`${s.replace(/[\s`<]+/g, " ").trim()}\``)
    .join(" · ");
}

/** The reply as a quote under its checkbox, between markers that `parseReplies` finds it by. */
function renderReply(id: string, reply: unknown): string[] {
  // Whatever Claude left in the file: nothing here may keep the PR from opening.
  const text = typeof reply === "string" ? reply.replace(/<(?=!)/g, "").trim() : "";
  return [
    `  <!-- orbit-reply:${id} -->`,
    ...text.split(/\r?\n/).map((line) => `  > ${line}`.trimEnd()),
    `  ${REPLY_END}`,
  ];
}

/** Renders the PR body with a machine-parseable checklist. */
export function renderPrBody(input: RenderInput): string {
  const { project, date, base, agent, processed, notProcessed } = input;
  const lines: string[] = [];

  lines.push(`## Feedback ${date} · ${project}`);
  lines.push("");
  lines.push(
    'Vink een punt **uit** om het terug te draaien: de commit wordt automatisch ' +
      'gerevert en het punt krijgt in Notion de status "Afgewezen". Bij merge gaan ' +
      'aangevinkte punten naar "Opgelost".'
  );
  lines.push("");
  lines.push(
    "De tekst onder een punt leest de klant na de merge, als reactie van wie merget, met " +
      `${inline(agent)} erbij genoemd. Pas hem hier gerust aan. Leeg is geen reactie.`
  );
  lines.push("");

  lines.push("### Verwerkt");
  if (processed.length === 0) {
    lines.push("");
    lines.push("_Geen punten automatisch verwerkt._");
  } else {
    for (const { item, shortSha, reply } of processed) {
      const suffix = [meta(item), shortSha].filter(Boolean).join(" · ");
      lines.push(
        `- [x] \`${item.id}\` **${inline(item.auteur)}** — "${truncate(item.comment)}"` +
          (suffix ? ` · ${suffix}` : "")
      );
      lines.push(...renderReply(item.id, reply));
    }
  }
  lines.push("");

  lines.push("### Niet verwerkt");
  if (notProcessed.length === 0) {
    lines.push("");
    lines.push("_Alles verwerkt._");
  } else {
    for (const { item, reason } of notProcessed) {
      lines.push(
        `- \`${item.id}\` **${inline(item.auteur)}** — "${truncate(item.comment)}" — ${inline(String(reason))}`
      );
    }
  }
  lines.push("");

  // Caveats the bot recorded in commit bodies — the checklist has no field for them.
  const withNotes = processed.filter((p) => p.notes.length > 0);
  if (withNotes.length > 0) {
    lines.push("### Kanttekeningen van de bot");
    for (const { item, notes } of withNotes) {
      for (const note of notes) {
        lines.push(`- \`${item.id}\` **${inline(item.auteur)}**: ${inline(note)}`);
      }
    }
    lines.push("");
  }

  lines.push(`<!-- orbit-agent:${inline(agent)} -->`);
  lines.push(`<!-- orbit-feedback v1 project=${project} base=${base} -->`);
  lines.push("");

  return lines.join("\n");
}

export interface ChecklistEntry {
  id: string;
  checked: boolean;
}

/** Parses the checklist lines from a PR body. Non-matching lines are ignored. */
export function parsePrBody(body: string): ChecklistEntry[] {
  const entries: ChecklistEntry[] = [];
  for (const line of body.split("\n")) {
    const m = line.match(CHECKLIST_LINE_RE);
    if (m) {
      entries.push({ id: m[2], checked: m[1].toLowerCase() === "x" });
    }
  }
  return entries;
}

/**
 * The replies as they are in the PR body now, edited or not, by id. Only right under a point's own
 * checkbox, with each marker alone on its line: a client's words are in this body too, but never
 * have a line to themselves. With or without the quote's `>`, as a reviewer may type under it.
 * An emptied one is left out; `null` is one whose end is gone, so there is no telling what it is.
 */
export function parseReplies(body: string): Map<string, string | null> {
  const replies = new Map<string, string | null>();
  const lines = body.split(/\r?\n/);
  for (let i = 0; i < lines.length - 1; i++) {
    const id = lines[i].match(CHECKLIST_LINE_RE)?.[2];
    if (!id || replies.has(id) || lines[i + 1].trim() !== `<!-- orbit-reply:${id} -->`) continue;
    const start = i + 2;
    let end = start;
    while (end < lines.length && lines[end].trim() !== REPLY_END && !CHECKLIST_LINE_RE.test(lines[end])) end++;
    if (lines[end]?.trim() !== REPLY_END) {
      replies.set(id, null);
      continue;
    }
    const text = lines
      .slice(start, end)
      .map((line) => line.replace(/^\s*(?:>\s?)?/, "").trimEnd())
      .join("\n")
      // A note a reviewer left for another: GitHub doesn't show it, nor should the client see it.
      .replace(/<!--[\s\S]*?-->/g, "")
      .trim();
    if (text) replies.set(id, text);
  }
  return replies;
}

/** Who wrote the replies in it. Alone on its line, so a client's words can't name another. */
export function parseAgent(body: string): string {
  return body.match(/^<!-- orbit-agent:(.+) -->\r?$/m)?.[1].trim() || DEFAULT_AGENT;
}

/**
 * Extracts `project`/`base` from the trailing HTML comment, if present: the last one alone on its
 * line, so a client's words can't name another base. Never one that git would read as an option.
 */
export function parsePrMeta(body: string): { project?: string; base?: string } {
  const m = [...body.matchAll(/^<!-- orbit-feedback v1 project=(\S+) base=([^\s-]\S*) -->\r?$/gm)].pop();
  return m ? { project: m[1], base: m[2] } : {};
}
