import type { Comment, CommentStatus } from "../types";

/** Whether feedback still asks for something. What was turned down is as done as what was resolved. */
export function isOpen(status: CommentStatus): boolean {
  return status !== "Opgelost" && status !== "Afgewezen";
}

/** The id of a comment's old `Antwoord`, shown as its first reply: also what `useSeen` calls it. */
export const answerId = (commentId: string) => `${commentId}+antwoord`;

/**
 * What there is to show, every reply directly under the comment it is about: a row in Notion can
 * answer another reply, but here a thread is one list. What hangs under something deleted goes with
 * it, and so does a reply whose comment isn't there. Without `replies` there are only comments.
 */
export function visibleComments(
  comments: readonly Comment[],
  { replies, deletedIds }: { replies: boolean; deletedIds: ReadonlySet<string> }
): Comment[] {
  const byId = new Map(comments.filter((c) => !deletedIds.has(c.id)).map((c) => [c.id, c]));
  const rootOf = (reply: Comment): Comment | undefined => {
    // Two rows in Notion can answer each other: then there is no comment to end at.
    const passed = new Set<string>();
    let at: Comment | undefined = reply;
    while (at?.parentId) {
      if (passed.has(at.id)) return undefined;
      passed.add(at.id);
      at = byId.get(at.parentId);
    }
    return at;
  };

  const shown: Comment[] = [];
  for (const c of byId.values()) {
    if (!c.parentId) {
      shown.push(c);
      continue;
    }
    const root = replies ? rootOf(c) : undefined;
    if (!root) continue;
    // It is where its comment is, also when a row made in Notion doesn't say so.
    shown.push(
      c.parentId === root.id && c.annotationId === root.annotationId
        ? c
        : { ...c, parentId: root.id, annotationId: root.annotationId, pagina: root.pagina, component: root.component }
    );
  }
  return shown;
}

/**
 * A thread as the one list it is read as, oldest first. A comment's old `Antwoord` comes right after
 * it, as a reply by `answerAuthor`: Notion doesn't say when it was written.
 */
export function flatThread(comments: readonly Comment[], answerAuthor: string): Comment[] {
  return comments
    .slice()
    .sort((a, b) => a.aangemaakt.localeCompare(b.aangemaakt))
    .flatMap((c) =>
      c.antwoord
        ? [
            c,
            {
              id: answerId(c.id),
              parentId: c.id,
              auteur: answerAuthor,
              comment: c.antwoord,
              antwoord: null,
              status: c.status,
              aangemaakt: "",
              annotationId: c.annotationId,
            },
          ]
        : [c]
    );
}
