import { buildNotionCommentProperties } from "../server";
import { SKIPPED_ANSWER, textObjects } from "../utils/notion-text";
import type { CommentStatus, FeedbackItem, Reactie } from "./types";
import { requireEnv, sleep } from "./util";

const NOTION_VERSION = "2022-06-28";
const API = "https://api.notion.com/v1";

/** Notion select options Orbit relies on, in lifecycle order. */
export const STATUSES: CommentStatus[] = [
  "Open",
  "In behandeling",
  "In review",
  "Opgelost",
  "Afgewezen",
];

/** Property names in the Notion database (Dutch, must match the schema exactly). */
export const PROPS = {
  naam: "Naam",
  project: "Project",
  annotationId: "Annotatie ID",
  comment: "Comment",
  auteur: "Auteur",
  status: "Status",
  pagina: "Pagina",
  label: "Label",
  component: "Component",
  bron: "Bron",
  antwoord: "Antwoord",
  pr: "PR",
  varianten: "Varianten",
  reactieOp: "Reactie op",
  emoji: "Emoji",
  notitie: "Notitie",
  agent: "Agent",
} as const;

function auth() {
  return {
    key: requireEnv("NOTION_API_KEY"),
    databaseId: requireEnv("NOTION_DATABASE_ID"),
  };
}

async function notionFetch(path: string, init: RequestInit, key: string): Promise<any> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${key}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Notion ${init.method ?? "GET"} ${path} → HTTP ${res.status}: ${text}`);
  }
  return res.json();
}

/** Every run of a rich-text property: a long value is split over several. */
function richText(prop: any): string {
  return (prop?.rich_text ?? []).map((t: any) => t.plain_text).join("");
}

function pageToItem(page: any, project: string): FeedbackItem {
  const p = page.properties ?? {};
  return {
    id: page.id,
    // Project is a relation, so the row holds the related page's id: the one that was queried.
    project,
    annotationId: richText(p[PROPS.annotationId]),
    label: richText(p[PROPS.label]),
    pagina: richText(p[PROPS.pagina]),
    auteur: richText(p[PROPS.auteur]),
    comment: richText(p[PROPS.comment]),
    component: richText(p[PROPS.component]),
    bron: richText(p[PROPS.bron]),
    status: (p[PROPS.status]?.select?.name as CommentStatus) ?? "Open",
    antwoord: richText(p[PROPS.antwoord]) || null,
    pr: p[PROPS.pr]?.url ?? "",
    varianten: richText(p[PROPS.varianten]),
    aangemaakt: page.created_time ?? "",
    bewerkt: page.last_edited_time ?? "",
    reacties: [],
  };
}

/** Every page of `project` that matches `filter`, oldest first. */
async function queryPages(project: string, filter: object): Promise<any[]> {
  const { key, databaseId } = auth();
  const pages: any[] = [];
  let cursor: string | undefined;

  do {
    const body = {
      filter: {
        and: [
          // Project is a Notion relation; `project` is the related page id.
          { property: PROPS.project, relation: { contains: project } },
          filter,
        ],
      },
      sorts: [{ timestamp: "created_time", direction: "ascending" }],
      page_size: 100,
      ...(cursor ? { start_cursor: cursor } : {}),
    };

    const data = await notionFetch(
      `/databases/${databaseId}/query`,
      { method: "POST", body: JSON.stringify(body) },
      key
    );

    pages.push(...data.results);
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);

  return pages;
}

/**
 * Fetches every comment for `project` whose status is in `statuses` (default: Open), each with its
 * replies. A reply has no status, so it is never one of the comments itself.
 */
export async function queryOpen(
  project: string,
  statuses: CommentStatus[] = ["Open"]
): Promise<FeedbackItem[]> {
  const pages = await queryPages(project, {
    or: statuses.map((s) => ({ property: PROPS.status, select: { equals: s } })),
  });
  const items = pages.map((page) => pageToItem(page, project));
  if (items.length === 0) return items;

  // On the missing status rather than on `Reactie op`: Notion refuses a filter on a column that
  // isn't there, and a database without replies has none.
  const replies = await queryPages(project, { property: PROPS.status, select: { is_empty: true } });
  const repliesTo = replyTree(replies);
  return items.map((item) => ({ ...item, reacties: repliesTo(item.id) }));
}

/** Notion's reply rows as a lookup: the replies to a page, each with its own under it. */
export function replyTree(pages: any[]): (id: string) => Reactie[] {
  const children = new Map<string, any[]>();
  for (const page of pages) {
    const parent = page.properties?.[PROPS.reactieOp]?.relation?.[0]?.id;
    if (parent) children.set(parent, [...(children.get(parent) ?? []), page]);
  }
  const repliesTo = (id: string, above: string[] = []): Reactie[] =>
    (children.get(id) ?? [])
      // Two rows that answer each other in Notion would never end.
      .filter((page) => !above.includes(page.id))
      .map((page) => ({
        auteur: richText(page.properties[PROPS.auteur]),
        comment: richText(page.properties[PROPS.comment]),
        aangemaakt: page.created_time ?? "",
        reacties: repliesTo(page.id, [...above, id]),
      }));
  return repliesTo;
}

export interface StatusUpdate {
  pr?: string;
  antwoord?: string;
  /** For us only: the comments API never gives it to the browser. */
  notitie?: string;
}

/** Sets `status` (and optionally PR/Antwoord/Notitie) on each page id, spaced for Notion rate limits. */
export async function updateStatus(
  ids: string[],
  status: CommentStatus,
  extra: StatusUpdate = {}
): Promise<void> {
  const { key } = auth();

  for (let i = 0; i < ids.length; i++) {
    const properties: Record<string, unknown> = {
      [PROPS.status]: { select: { name: status } },
    };
    if (extra.pr) properties[PROPS.pr] = { url: extra.pr };
    if (extra.antwoord !== undefined) {
      properties[PROPS.antwoord] = { rich_text: textObjects(extra.antwoord) };
    }
    if (extra.notitie !== undefined) {
      properties[PROPS.notitie] = { rich_text: textObjects(extra.notitie) };
    }

    const patch = () =>
      notionFetch(`/pages/${ids[i]}`, { method: "PATCH", body: JSON.stringify({ properties }) }, key);
    try {
      await patch();
    } catch (err) {
      const message = String(err);
      if (/archived/i.test(message)) {
        // The client took it back while it was being worked on. The rest still needs its status.
        process.stdout.write(`Let op: ${ids[i]} is intussen verwijderd; overgeslagen.\n`);
      } else if (PROPS.notitie in properties && message.includes(PROPS.notitie)) {
        // A database from before the column: the status matters more than the reason.
        process.stdout.write(
          `Let op: geen property "${PROPS.notitie}" (rich_text) in Notion. ${ids[i]}: ${extra.notitie}\n`
        );
        delete properties[PROPS.notitie];
        await patch();
      } else throw err;
    }

    if (i < ids.length - 1) await sleep(350); // ~3 requests/second
  }
}

export interface ReplyFrom {
  /** A reply under the comment, for a project with `comments.replies`; else its `Antwoord`. */
  asReply: boolean;
  /** Who approved it: whoever merged the PR. */
  auteur: string;
  /** Who wrote it with them. */
  agent: string;
}

/** Where there is no label to say it: `Antwoord` is only text. */
const madeWith = (text: string, agent: string) => `${text}\n\nSamen met ${agent} gemaakt.`;

/**
 * What the client reads about a solved point: a reply under the comment, or with `asReply` off its
 * `Antwoord`, which shows whether the project has `comments.replies` or not. Either way it says an
 * agent wrote it too. Run again, as a workflow can be, it adds nothing. Returns whether it wrote
 * something.
 */
export async function postReply(id: string, reply: string, { asReply, auteur, agent }: ReplyFrom): Promise<boolean> {
  const { key, databaseId } = auth();
  const page = await notionFetch(`/pages/${id}`, { method: "GET" }, key);
  // Deleted by the client in the meantime.
  if (page.archived || page.in_trash) return false;
  const p = page.properties ?? {};

  if (!asReply) {
    const text = madeWith(reply, agent);
    const old = richText(p[PROPS.antwoord]);
    if (old === text || old.endsWith(`\n\n${text}`)) return false;
    // What someone wrote there stays; a reason for skipping it earlier doesn't.
    const antwoord = old && !old.startsWith(SKIPPED_ANSWER) ? `${old}\n\n${text}` : text;
    await notionFetch(
      `/pages/${id}`,
      { method: "PATCH", body: JSON.stringify({ properties: { [PROPS.antwoord]: { rich_text: textObjects(antwoord) } } }) },
      key
    );
    return true;
  }

  const pr: string = p[PROPS.pr]?.url ?? "";
  let cursor: string | undefined;
  do {
    const replies = await notionFetch(
      `/databases/${databaseId}/query`,
      {
        method: "POST",
        body: JSON.stringify({
          filter: { property: PROPS.reactieOp, relation: { contains: id } },
          page_size: 100,
          ...(cursor ? { start_cursor: cursor } : {}),
        }),
      },
      key
    );
    // One per PR, whatever its text became: feedback opened again gets a reply from the next PR.
    const done = replies.results.some(
      ({ properties: r }: any) =>
        (pr && r[PROPS.pr]?.url === pr) ||
        (richText(r[PROPS.auteur]) === auteur && [reply, madeWith(reply, agent)].includes(richText(r[PROPS.comment])))
    );
    if (done) return false;
    cursor = replies.has_more ? replies.next_cursor : undefined;
  } while (cursor);

  // Where it is comes from the comment, as for a reply written in Orbit.
  const properties = buildNotionCommentProperties(
    {
      annotationId: richText(p[PROPS.annotationId]),
      auteur,
      comment: reply,
      pagina: richText(p[PROPS.pagina]),
      label: richText(p[PROPS.label]),
      component: richText(p[PROPS.component]),
      parentId: id,
    },
    p[PROPS.project]?.relation?.[0]?.id
  );
  if (pr) properties[PROPS.pr] = { url: pr };
  properties[PROPS.agent] = { rich_text: textObjects(agent) };
  const create = () =>
    notionFetch(
      "/pages",
      { method: "POST", body: JSON.stringify({ parent: { database_id: databaseId }, properties }) },
      key
    );
  try {
    await create();
  } catch (err) {
    if (!String(err).includes(`${PROPS.agent} is not a property`)) throw err;
    // A database from before the column: then the text says it. Never a reply that keeps it quiet.
    process.stdout.write(`Let op: geen property "${PROPS.agent}" (rich_text) in Notion; de vermelding staat in de tekst.\n`);
    delete properties[PROPS.agent];
    properties[PROPS.comment] = { rich_text: textObjects(madeWith(reply, agent)) };
    await create();
  }
  return true;
}

/** Returns the raw database object (for schema validation). */
export async function getDatabase(): Promise<any> {
  const { key, databaseId } = auth();
  return notionFetch(`/databases/${databaseId}`, { method: "GET" }, key);
}
