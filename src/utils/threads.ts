import type { Comment, CommentStatus } from "../types";

/** Whether feedback still asks for something. What was turned down is as done as what was resolved. */
export function isOpen(status: CommentStatus): boolean {
  return status !== "Opgelost" && status !== "Afgewezen";
}

/** The id of a comment's old `Antwoord`, shown as its first reply: also what `useSeen` calls it. */
export const answerId = (commentId: string) => `${commentId}+antwoord`;

function byParent(comments: readonly Comment[]): Map<string, Comment[]> {
  const children = new Map<string, Comment[]>();
  for (const comment of comments) {
    if (!comment.parentId) continue;
    const list = children.get(comment.parentId);
    if (list) list.push(comment);
    else children.set(comment.parentId, [comment]);
  }
  return children;
}

/**
 * What there is to show. A deleted comment goes, unless someone replied to it: then its place stays
 * as `deleted`, without its text or name, and the replies stay under it. Without `replies` there are
 * only comments, so a deleted one always goes.
 */
export function visibleComments(
  comments: readonly Comment[],
  { replies, deletedIds }: { replies: boolean; deletedIds: ReadonlySet<string> }
): Comment[] {
  const list = replies ? comments : comments.filter((c) => !c.parentId);
  const children = byParent(list);
  const isDeleted = (c: Comment) => !!c.deleted || deletedIds.has(c.id);
  const stays = (c: Comment, above: ReadonlySet<string> = new Set()): boolean =>
    !isDeleted(c) ||
    (children.get(c.id) ?? []).some((child) => !above.has(child.id) && stays(child, new Set(above).add(c.id)));

  return list
    .filter((c) => stays(c))
    .map((c) =>
      isDeleted(c) ? { ...c, deleted: true, auteur: "", comment: "", antwoord: null, varianten: undefined } : c
    );
}

export interface ThreadNode {
  comment: Comment;
  /** What a reply to this one hangs on: itself, or for an old `Antwoord` the comment it is on. */
  target: Comment;
  replies: ThreadNode[];
}

/**
 * A flat list as a thread: the comments in the order given, under each its replies, oldest first,
 * as deep as they go. A comment's old `Antwoord` is its first reply, by `answerAuthor`. A reply to
 * something that isn't in the list has no place, and is left out.
 */
export function buildThread(comments: readonly Comment[], answerAuthor: string): ThreadNode[] {
  const children = byParent(comments);
  const node = (comment: Comment): ThreadNode => {
    const replies = (children.get(comment.id) ?? [])
      .slice()
      .sort((a, b) => a.aangemaakt.localeCompare(b.aangemaakt))
      .map(node);
    if (comment.antwoord) {
      const answer: Comment = {
        id: answerId(comment.id),
        parentId: comment.id,
        auteur: answerAuthor,
        comment: comment.antwoord,
        antwoord: null,
        status: comment.status,
        // Notion doesn't say when it was written.
        aangemaakt: "",
        annotationId: comment.annotationId,
      };
      replies.unshift({ comment: answer, target: comment, replies: [] });
    }
    return { comment, target: comment, replies };
  };
  // From the top down, so two rows in Notion that answer each other are never reached.
  return comments.filter((c) => !c.parentId).map(node);
}

/** Every reply under a comment, however deep. A deleted one is no longer a reply to read. */
export function repliesOf(node: ThreadNode): Comment[] {
  return node.replies.flatMap((reply) => [...(reply.comment.deleted ? [] : [reply.comment]), ...repliesOf(reply)]);
}
