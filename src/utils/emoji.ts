import type { CommentEmoji } from "../types";

/** What a viewer can say to a comment without words. No check mark: that would read as its status. */
export const EMOJIS = ["👍", "❤️", "🎉", "😄", "👀", "🙏"] as const;

/** The viewer's own, before the server has said which id is theirs. */
export const ME = "me";

/** Notion may drop the invisible selector that asks for the colour version of ❤️. */
const bare = (emoji: string) => emoji.replace(/\uFE0F/g, "");

export function knownEmoji(emoji: unknown): string | undefined {
  return typeof emoji === "string" ? EMOJIS.find((known) => bare(known) === bare(emoji)) : undefined;
}

/** "👍 Klant A · 7f3a…": the emoji, who, and the id of the browser it came from. */
const LINE = /^(\S+)\s+(.*?)\s+·\s+([0-9a-f]+)$/;

function parseLine(line: string): CommentEmoji | undefined {
  const [, sign, name, by] = LINE.exec(line.trim()) ?? [];
  const emoji = knownEmoji(sign);
  return emoji ? { emoji, name, by } : undefined;
}

/** The `Emoji` column of a row, one line each. A line someone typed in Notion that isn't one is skipped. */
export function parseEmoji(text: string): CommentEmoji[] {
  return text.split("\n").flatMap((line) => parseLine(line) ?? []);
}

/** The column with this one added or taken away. Everyone else's lines stay as they are. */
export function writeEmoji(text: string, { emoji, name, by }: CommentEmoji, on: boolean): string {
  const lines = text.split("\n").filter((line) => {
    const entry = parseLine(line);
    return line.trim() && !(entry?.emoji === emoji && entry.by === by);
  });
  if (on) lines.push(`${emoji} ${name} · ${by}`);
  return lines.join("\n");
}

/** What a comment's emoji are with the viewer's own clicks on top, which the API may not have yet. */
export function withOwnEmoji(
  entries: readonly CommentEmoji[],
  edits: ReadonlyMap<string, boolean> | undefined,
  viewer: { id: string; name: string }
): CommentEmoji[] {
  if (!edits?.size) return [...entries];
  const isEdited = (c: CommentEmoji) => (c.by === viewer.id || c.by === ME) && edits.has(c.emoji);
  const added = [...edits].filter(([, on]) => on).map(([emoji]) => ({ emoji, name: viewer.name, by: viewer.id }));
  return [...entries.filter((c) => !isEdited(c)), ...added];
}

/** Per emoji who gave it, in the order of the picker, so a click never moves the others. */
export function groupEmoji(entries: readonly CommentEmoji[], viewerId: string) {
  return EMOJIS.map((emoji) => {
    const given = entries.filter((c) => c.emoji === emoji);
    return { emoji, others: given.filter((c) => c.by !== viewerId).map((c) => c.name), mine: given.some((c) => c.by === viewerId) };
  }).filter(({ others, mine }) => mine || others.length > 0);
}
