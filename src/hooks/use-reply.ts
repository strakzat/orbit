import { useCallback } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { postComment } from "../utils/post-comment";
import type { Comment } from "../types";

/**
 * Sends a reply to a comment in the background, through the outbox a new comment goes through. It
 * belongs where that comment does, wherever the viewer is now, and it has no screenshot or variants of
 * its own. In the tour it stays in the browser.
 */
export function useReply() {
  const { commentsConfig, project, tourStep, addTourComment, sendFeedback, rememberOwnComment } =
    useAnnotationsSafe();
  const touring = tourStep !== null;
  const apiBase = commentsConfig?.apiBase ?? "";

  return useCallback(
    (parent: Comment, data: { auteur: string; comment: string }) => {
      const reply = {
        ...data,
        parentId: parent.id,
        annotationId: parent.annotationId,
        pagina: parent.pagina,
        label: parent.label,
        component: parent.component,
      };
      if (touring) return addTourComment(reply);
      sendFeedback(reply, async () => {
        const created = await postComment(apiBase, { project, ...reply });
        if (created?.deleteToken) rememberOwnComment(created.id, created.deleteToken);
        return created;
      });
    },
    [touring, apiBase, project, addTourComment, sendFeedback, rememberOwnComment]
  );
}
