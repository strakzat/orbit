import { useMemo } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { answerId } from "../utils/threads";
import type { RowReplies } from "../components/feedback-row";

/** What is under each comment, for its row in a list: how many replies, and how many are new. */
export function useRowReplies(): Map<string, RowReplies> {
  const { commentsConfig, allComments, allReplies, unseenReplyIds } = useAnnotationsSafe();
  return useMemo(() => {
    const under = new Map<string, RowReplies>();
    if (!commentsConfig?.replies) return under;
    const add = (id: string, replyId: string) => {
      const { count, unseen } = under.get(id) ?? { count: 0, unseen: 0 };
      under.set(id, { count: count + 1, unseen: unseen + (unseenReplyIds.has(replyId) ? 1 : 0) });
    };
    for (const c of allReplies) if (c.parentId) add(c.parentId, c.id);
    // An old answer is a reply too.
    for (const c of allComments) if (c.antwoord) add(c.id, answerId(c.id));
    return under;
  }, [commentsConfig, allComments, allReplies, unseenReplyIds]);
}
