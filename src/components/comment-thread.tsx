import React, { useState, useEffect, useRef } from "react";
import { useAnnotationStyles } from "../styles/inject";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { CommentCard } from "./comment-card";
import { CommentForm } from "./comment-form";
import { useReply } from "../hooks/use-reply";
import { fill } from "../labels";
import { answerId, buildThread, type ThreadNode } from "../utils/threads";
import { cx } from "../utils/cx";
import type { Comment } from "../types";

// How deep a reply still moves in. The panel is narrow, so below this they line up, and each says
// who it answers.
const MAX_INDENT = 2;

interface CommentThreadProps {
  comments: Comment[];
  isLoading: boolean;
  error: string | null;
}

export function CommentThread({ comments, isLoading, error }: CommentThreadProps) {
  useAnnotationStyles();
  const { labels, commentsConfig, tourStep, getDraft, isOwnComment, deleteComment, discardComment } =
    useAnnotationsSafe();
  const withReplies = !!commentsConfig?.replies;
  const sendReply = useReply();
  // Where the composer is open. Not touched yet, it is where a reply was left unsent.
  const [picked, setPicked] = useState<string | null | undefined>(undefined);
  const ref = useRef<HTMLDivElement>(null);
  // Said once a comment of the viewer's is gone; the focus stays in the thread it was in.
  const [notice, setNotice] = useState("");

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const status = React.createElement("span", { className: "orbit-sr-only", role: "status" }, notice);
  const remove = (id: string) => async () => {
    await deleteComment(id);
    setNotice(labels.commentDeleted);
    ref.current?.focus();
  };

  // Never sent, so nothing to ask the API: it only leaves this page.
  const discard = (id: string) => async () => {
    discardComment(id);
    setNotice(labels.commentDeleted);
    ref.current?.focus();
  };

  if (comments.length === 0) {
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
      message,
      // The last comment deleted: the notice still has to be said.
      status
    );
  }

  const card = (comment: Comment, extra?: Partial<React.ComponentProps<typeof CommentCard>>) =>
    React.createElement(CommentCard, {
      key: comment.id,
      comment,
      onDelete: comment.deleted
        ? undefined
        : comment.delivery === "failed"
          ? discard(comment.id)
          : isOwnComment(comment.id)
            ? remove(comment.id)
            : undefined,
      ...extra,
    });

  if (!withReplies) {
    return React.createElement(
      "div",
      { ref, tabIndex: -1, className: "orbit-root orbit-thread" },
      status,
      ...comments.map((comment) => card(comment))
    );
  }

  const draftKey = (id: string) => `reply:${id}`;
  const replyingTo = picked === undefined ? comments.flatMap((c) => [c.id, answerId(c.id)]).find((id) => getDraft(draftKey(id))) : picked;
  const focusReply = (id: string) =>
    ref.current?.querySelector<HTMLElement>(`[data-orbit-reply="${CSS.escape(id)}"]`)?.focus();

  const item = (node: ThreadNode, depth: number, parent?: Comment): React.ReactElement => {
    const { comment, target } = node;
    // Its id is the API's by then. Until it is there, a reply has nothing to hang on.
    const canReply = !comment.deleted && (!target.delivery || target.delivery === "sent");
    const isReplying = canReply && replyingTo === comment.id;
    return React.createElement(
      "li",
      { key: comment.id, className: "orbit-thread__item" },
      card(comment, {
        replyTo: depth > MAX_INDENT ? parent?.auteur : undefined,
        isReplying,
        onReply: canReply ? () => setPicked(isReplying ? null : comment.id) : undefined,
      }),
      isReplying &&
        React.createElement(
          "div",
          {
            className: cx("orbit-thread__compose", comment.parentId && "orbit-thread__compose--reply"),
            // Escape closes the composer, not the thread around it. What was typed is kept.
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key !== "Escape" || e.nativeEvent.isComposing) return;
              e.stopPropagation();
              setPicked(null);
              focusReply(comment.id);
            },
          },
          React.createElement(CommentForm, {
            draftKey: draftKey(comment.id),
            // Opened by the viewer. Back with an unsent reply, the focus stays where the thread put it.
            autoFocus: picked !== undefined,
            label: fill(labels.replyActionTo, { name: comment.auteur }),
            placeholder: labels.replyPlaceholder,
            onSubmit: async (data) => {
              sendReply(target, data);
              setPicked(null);
              if (tourStep === null) setNotice(labels.replyPlaced);
              focusReply(comment.id);
            },
          })
        ),
      node.replies.length > 0 &&
        React.createElement(
          "ul",
          {
            role: "list",
            className: cx("orbit-thread__replies", depth >= MAX_INDENT && "orbit-thread__replies--flat"),
          },
          ...node.replies.map((reply) => item(reply, depth + 1, comment))
        )
    );
  };

  return React.createElement(
    "div",
    { ref, tabIndex: -1, className: "orbit-root orbit-thread" },
    status,
    React.createElement(
      "ul",
      { role: "list", className: "orbit-thread__list" },
      ...buildThread(comments, labels.replyAnswerAuthor).map((node) => item(node, 0))
    )
  );
}
