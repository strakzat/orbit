import type { CommentStatus, Reactie } from "../types";
import { queryOpen, updateStatus } from "../notion";
import { DEFAULT_MANIFEST, writeJson, type Manifest } from "../manifest";
import { type Args, flagStr, flagBool, fail } from "../util";

export async function fetchCommand(args: Args): Promise<void> {
  const project = flagStr(args, "project") || process.env.ORBIT_PROJECT || process.env.NOTION_PROJECT_ID || "";
  if (!project) fail("--project of ORBIT_PROJECT is verplicht.");

  const base = flagStr(args, "base", "main");
  const out = flagStr(args, "out", DEFAULT_MANIFEST);
  const statuses = (flagStr(args, "status", "Open")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean) as CommentStatus[]);

  const items = await queryOpen(project, statuses);

  const manifest: Manifest = {
    project,
    base,
    generatedAt: new Date().toISOString(),
    items,
  };
  writeJson(out, manifest);

  if (flagBool(args, "claim") && items.length > 0) {
    await updateStatus(
      items.map((i) => i.id),
      "In behandeling"
    );
  }

  // Markdown summary to stdout.
  const out_lines: string[] = [];
  out_lines.push(`# ${items.length} open feedbackpunt(en) — ${project}`);
  out_lines.push("");
  // Anyone can post feedback, and an agent reads this: a comment stays on its own line, or it
  // could write entries of its own into the list.
  const line = (text: string) => text.replace(/\s+/g, " ").trim();
  const addReplies = (replies: Reactie[], indent: string) => {
    for (const reply of replies) {
      const text = reply.comment ? `**${line(reply.auteur)}**: "${line(reply.comment)}"` : "(verwijderd)";
      out_lines.push(`${indent}- reactie van ${text}`);
      addReplies(reply.reacties, `${indent}  `);
    }
  };
  for (const item of items) {
    const where = [item.bron, item.component, item.pagina, item.label]
      .filter(Boolean)
      .map(line)
      .join(" · ");
    out_lines.push(`- \`${item.id}\` **${line(item.auteur)}**: "${line(item.comment)}"`);
    if (where) out_lines.push(`  - ${where}`);
    if (item.annotationId) out_lines.push(`  - selector: \`${line(item.annotationId)}\``);
    if (item.varianten) out_lines.push(`  - varianten: ${item.varianten.split("\n").map(line).join(" · ")}`);
    addReplies(item.reacties, "  ");
  }
  process.stdout.write(out_lines.join("\n") + "\n");
}
