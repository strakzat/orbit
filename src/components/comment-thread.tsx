import React, { useState, useEffect, useRef } from "react";
import { useAnnotationStyles } from "../styles/inject";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { CommentCard } from "./comment-card";
import { flatThread } from "../utils/threads";
import type { Comment } from "../types";

/** A comment or a reply in a thread, with its bin if the viewer wrote it. */
export function ThreadComment({ comment, onDeleted }: { comment: Comment; onDeleted?: () => void }) {
  const { labels, commentsConfig, allReplies, isOwnComment, deleteComment, discardComment, announce } =
    useAnnotationsSafe();
  const failed = comment.delivery === "failed";
  // Its replies go with it, an old `Antwoord` among them.
  const replies = commentsConfig?.replies
    ? allReplies.filter((c) => c.parentId === comment.id).length + (comment.antwoord ? 1 : 0)
    : 0;

  return React.createElement(CommentCard, {
    comment,
    deleteReplies: replies,
    onDelete:
      failed || isOwnComment(comment.id)
        ? async (closeDialog: () => void) => {
            // Never sent, so nothing to ask the API: it only leaves this page.
            if (failed) {
              closeDialog();
              discardComment(comment.id);
            } else await deleteComment(comment.id, closeDialog);
            announce(comment.parentId ? labels.replyDeleted : replies ? labels.threadDeleted : labels.commentDeleted);
            onDeleted?.();
          }
        : undefined,
  });
}

interface CommentThreadProps {
  comments: Comment[];
  isLoading: boolean;
  error: string | null;
  /** The comment that is already above the list, as what the thread is about. */
  headId?: string;
  /** Takes the focus after a delete, for a thread whose list goes with its last comment. */
  onDeleted?: () => void;
}

/** What was said in a thread, as one list: with `comments.replies` on, comments and replies alike. */
export function CommentThread({ comments, isLoading, error, headId, onDeleted }: CommentThreadProps) {
  useAnnotationStyles();
  const { labels, commentsConfig } = useAnnotationsSafe();
  const withReplies = !!commentsConfig?.replies;
  const ref = useRef<HTMLDivElement>(null);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  // The focus stays in the thread the comment was in.
  const afterDelete = onDeleted ?? (() => ref.current?.focus());
  const list = withReplies
    ? flatThread(comments, labels.replyAnswerAuthor).filter((c) => c.id !== headId)
    : comments;

  if (list.length === 0) {
    const [message, isError] = isLoading
      ? [labels.commentsLoading, false]
      : error
        ? [labels.commentsError, true]
        : [labels.commentsEmpty, false];

    // role changes with the message so a failure interrupts and a status does not.
    return React.createElement(
      "div",
      {
        ref,
        tabIndex: -1,
        className: isError ? "orbit-root orbit-empty orbit-empty--error" : "orbit-root orbit-empty",
        role: isError ? "alert" : "status",
      },
      message
    );
  }

  return React.createElement(
    "div",
    { ref, tabIndex: -1, className: "orbit-root orbit-thread" },
    withReplies
      ? React.createElement(
          "ul",
          { role: "list", className: "orbit-thread__list", "aria-label": labels.repliesLabel },
          ...list.map((comment) =>
            React.createElement("li", { key: comment.id }, React.createElement(ThreadComment, { comment, onDeleted: afterDelete }))
          )
        )
      : list.map((comment) => React.createElement(ThreadComment, { key: comment.id, comment, onDeleted: afterDelete }))
  );
}
