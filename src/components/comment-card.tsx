import React, { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { cx } from "../utils/cx";
import { avatarColor, initials, relativeTime } from "../utils/format";
import { fill } from "../labels";
import { isComponentWide } from "../utils/route-matching";
import { canRetry } from "../utils/send-failure";
import { EmojiChips, EmojiPicker } from "./comment-emoji";
import { groupEmoji } from "../utils/emoji";
import { ConfirmDialog } from "./confirm-dialog";
import { FailureText } from "./failure-text";
import { StatusPill } from "./status-pill";
import { StudioMark, TrashIcon } from "../icons";
import { isStudio } from "../limits";
import { answerId } from "../utils/threads";
import { PlaceTrail } from "./place-trail";
import { OldAnswer } from "./feedback-row";
import { CommentVariants } from "./variants-chip";
import type { Comment } from "../types";

export interface CommentCardProps {
  comment: Comment;
  /** The viewer's own comment, in a thread: it can be deleted, after a question. */
  onDelete?: (closeDialog: () => void) => Promise<void>;
  /** How many replies go with it, which makes it a thread to delete. */
  deleteReplies?: number;
}

/**
 * One comment in a thread. An avatar monogram sits in its own column; the author, a relative time
 * and the status share the first row, the comment text and an old answer follow beneath.
 */
export function CommentCard({
  comment,
  onDelete,
  deleteReplies = 0,
}: CommentCardProps) {
  const { labels, retryComment, commentsConfig, emojiOf, emojiId, setEmoji, announce } = useAnnotationsSafe();
  // Only on a row of its own in Notion: not one on its way, nor an old `Antwoord`.
  const canEmoji =
    !!commentsConfig?.emoji &&
    (!comment.delivery || comment.delivery === "sent") &&
    comment.id !== answerId(comment.parentId ?? "");
  const emoji = canEmoji ? groupEmoji(emojiOf(comment), emojiId) : [];
  const [picking, setPicking] = useState(false);
  const [emojiFailed, setEmojiFailed] = useState(false);
  const smileRef = useRef<HTMLButtonElement>(null);
  const toggleEmoji = async (sign: string) => {
    const group = emoji.find((g) => g.emoji === sign);
    const on = !group?.mine;
    // The last of its kind takes its chip along, and the focus with it.
    if (!on && !group?.others.length) smileRef.current?.focus();
    setEmojiFailed(false);
    announce(fill(on ? labels.emojiAdded : labels.emojiRemoved, { emoji: sign }));
    try {
      await setEmoji(comment.id, sign, on);
    } catch {
      setEmojiFailed(true);
    }
  };
  // Deleting asks first, in a dialog.
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const trashRef = useRef<HTMLButtonElement>(null);
  const words = comment.parentId
    ? { action: labels.replyDelete, title: labels.replyDeleteConfirm, body: labels.commentDeleteBody }
    : deleteReplies > 0
      ? {
          action: labels.threadDelete,
          title: labels.threadDeleteConfirm,
          body: deleteReplies === 1 ? labels.threadDeleteBodyOne : fill(labels.threadDeleteBody, { count: deleteReplies }),
        }
      : { action: labels.commentDelete, title: labels.commentDeleteConfirm, body: labels.commentDeleteBody };

  // Gone from the page before the focus moves: behind an open dialog nothing can take it.
  const close = () => {
    flushSync(() => {
      setConfirming(false);
      setDeleting(false);
      setDeleteFailed(false);
    });
    trashRef.current?.focus();
  };
  const confirmDelete = async () => {
    if (!onDelete || deleting) return;
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await onDelete(close);
    } catch {
      setDeleteFailed(true);
      setDeleting(false);
    }
  };
  const when =
    comment.delivery === "sending"
      ? labels.commentSending
      : comment.delivery === "failed"
        ? labels.commentNotSent
        : comment.aangemaakt && relativeTime(comment.aangemaakt, labels);
  // Never the name alone for what an agent wrote along with them.
  const byline = [comment.agent && fill(labels.replyWithAgent, { agent: comment.agent }), when].filter(Boolean).join(" · ");
  return React.createElement(
    "div",
    {
      className: cx(
        "orbit-comment",
        comment.parentId && "orbit-comment--reply"
      ),
    },

    React.createElement(
      "span",
      { className: "orbit-avatar", "data-orbit-avatar": avatarColor(comment.auteur), "aria-hidden": true },
      isStudio(comment.auteur) ? React.createElement(StudioMark) : initials(comment.auteur)
    ),

    React.createElement(
      "div",
      { className: "orbit-comment__body" },

      React.createElement(
        "div",
        { className: "orbit-comment__head" },
        // Together, so that beside a long name who it was written with moves down as one.
        React.createElement(
          "span",
          { className: "orbit-comment__by" },
          React.createElement("span", { className: "orbit-comment__author" }, comment.auteur),
          React.createElement("span", { className: "orbit-comment__time-rel" }, byline)
        ),
        // Before the status, so the status stays at the edge while this is out of sight.
        canEmoji &&
          React.createElement(EmojiPicker, {
            open: picking,
            mine: new Set(emoji.filter((g) => g.mine).map((g) => g.emoji)),
            buttonRef: smileRef,
            onOpenChange: setPicking,
            onPick: toggleEmoji,
          }),
        // Only a comment has a status; a reply is part of the talk about it.
        !comment.parentId && React.createElement(StatusPill, { status: comment.status }),
        onDelete &&
          React.createElement(
            "button",
            {
              ref: trashRef,
              type: "button",
              className: cx(
                "orbit-icon-button",
                "orbit-comment__action",
                "orbit-comment__delete",
                confirming && "orbit-comment__action--open"
              ),
              onClick: () => setConfirming(true),
              "aria-label": words.action,
              "aria-haspopup": "dialog",
              title: words.action,
            },
            React.createElement(TrashIcon, { size: 14 })
          )
      ),

      React.createElement("div", { className: "orbit-comment__text" }, comment.comment),

      // In a component's thread the head says which component: each comment says which instance.
      isComponentWide(comment)
        ? React.createElement(PlaceTrail, {
            className: "orbit-comment__place",
            element: comment.label,
          })
        : null,

      emoji.length > 0 && React.createElement(EmojiChips, { groups: emoji, onToggle: toggleEmoji }),
      emojiFailed && React.createElement("p", { className: "orbit-error", role: "alert" }, labels.emojiError),

      // The toast is gone after a while; the comment and its retry stay here.
      comment.delivery === "failed" &&
        React.createElement(
          "p",
          { className: "orbit-comment__failure" },
          React.createElement(FailureText, { failure: comment.deliveryFailure })
        ),
      comment.delivery === "failed" &&
        canRetry(comment.deliveryFailure) &&
        React.createElement(
          "button",
          {
            type: "button",
            className: "orbit-comment__button orbit-comment__retry",
            onClick: () => retryComment(comment.id),
          },
          labels.commentRetry
        ),

      React.createElement(CommentVariants, { varianten: comment.varianten }),

      // With replies on, it is the first of them: in the thread, and in the count.
      comment.antwoord && !commentsConfig?.replies && React.createElement(OldAnswer, { text: comment.antwoord }),

      confirming &&
        React.createElement(ConfirmDialog, {
          title: words.title,
          body: words.body,
          confirmLabel: labels.commentDeleteSubmit,
          cancelLabel: labels.commentDeleteCancel,
          busy: deleting,
          error: deleteFailed ? labels.commentDeleteError : undefined,
          onConfirm: confirmDelete,
          onCancel: close,
        })
    )
  );
}
