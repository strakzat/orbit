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
import { MessageSquareTextIcon, TrashIcon } from "../icons";
import { answerId } from "../utils/threads";
import { parseVariantLines } from "../utils/variants";
import { PlaceTrail } from "./place-trail";
import { VariantsChip } from "./variants-chip";
import type { Comment } from "../types";

export interface CommentCardProps {
  comment: Comment;
  /** A row of the panel's list: where it is and how many replies, and not what only its thread shows. */
  inList?: boolean;
  /** Leaves the pages out of where it is: the list is already of one page. */
  hidePages?: boolean;
  /**
   * Opens this comment's thread on the page. Leave it out for a thread inside a
   * popover, where the comments are already shown in full.
   */
  onSelect?: (e: React.MouseEvent<HTMLElement>) => void;
  isActive?: boolean;
  activateLabel?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  /** The viewer's own comment, in a thread: it can be deleted, after a question. */
  onDelete?: (closeDialog: () => void) => Promise<void>;
  /** How many replies go with it, which makes it a thread to delete. */
  deleteReplies?: number;
  /** In the panel's list: how many replies there are, and whether the viewer has one to read. */
  replies?: { count: number; unseen: boolean };
}

/**
 * One comment, as it appears in a thread and in the panel's feedback list. An avatar
 * monogram sits in its own column; the author, a relative time and the status share
 * the first row, the comment text and any admin reply follow beneath.
 */
export function CommentCard({
  comment,
  inList,
  hidePages,
  onSelect,
  isActive,
  activateLabel,
  onMouseEnter,
  onMouseLeave,
  onDelete,
  deleteReplies = 0,
  replies,
}: CommentCardProps) {
  const { labels, retryComment, commentsConfig, emojiOf, emojiId, setEmoji, announce } = useAnnotationsSafe();
  // In a thread only, and only on a row of its own in Notion: not one on its way, nor an old `Antwoord`.
  const canEmoji =
    !!commentsConfig?.emoji &&
    !inList &&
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
  // A whole component is on many pages: the one it was written on says little.
  const pagina = hidePages || isComponentWide(comment) ? undefined : comment.pagina;
  // What sets this comment apart: the variants on their default say nothing. Written without ids,
  // Orbit can't tell which those are and applies nothing: then the chip only says what it read.
  const variantLines = parseVariantLines(comment.varianten);
  const changedVariants = variantLines.filter((line) => line.changed);
  const onlyText = !variantLines.some((line) => line.id);
  // In the list a comment is short, as its thread has the rest. One without an element (a row made by
  // hand in Notion) has no thread to open: the list is the only place to read it, so it says it all.
  const short = !!inList && !!onSelect;
  const showsAnswer = !!comment.antwoord && !short && (!!inList || !commentsConfig?.replies);
  // An old `Antwoord` is a reply too, also where replies are off. Not counted where it is written out.
  const replyTotal = (replies?.count ?? (comment.antwoord ? 1 : 0)) - (inList && showsAnswer ? 1 : 0);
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
  return React.createElement(
    "div",
    {
      className: cx(
        "orbit-comment",
        inList && "orbit-comment--row",
        short && "orbit-comment--short",
        isActive && "orbit-comment--active",
        comment.parentId && "orbit-comment--reply"
      ),
      onMouseEnter,
      onMouseLeave,
    },

    onSelect &&
      React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-comment__target",
          onClick: onSelect,
          "aria-expanded": !!isActive,
        },
        React.createElement(
          "span",
          { className: "orbit-sr-only" },
          activateLabel ?? fill(labels.feedbackFrom, { name: comment.auteur })
        )
      ),

    React.createElement(
      "span",
      { className: "orbit-avatar", "data-orbit-avatar": avatarColor(comment.auteur), "aria-hidden": true },
      initials(comment.auteur)
    ),

    React.createElement(
      "div",
      { className: "orbit-comment__body" },

      React.createElement(
        "div",
        { className: "orbit-comment__head" },
        React.createElement(
          "span",
          { className: "orbit-comment__author" },
          comment.auteur
        ),
        React.createElement(
          "span",
          { className: "orbit-comment__time-rel" },
          comment.delivery === "sending"
            ? labels.commentSending
            : comment.delivery === "failed"
              ? labels.commentNotSent
              : comment.aangemaakt && relativeTime(comment.aangemaakt, labels)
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
      isComponentWide(comment) && !inList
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
      // Not in the panel's list: the card opens the thread, and the button is there.
      comment.delivery === "failed" &&
        !inList &&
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

      // The variants it was written in, when they differ from where the prototype starts.
      !short && (changedVariants.length > 0 || (variantLines.length > 0 && onlyText))
        ? React.createElement(VariantsChip, {
            label: onlyText ? labels.variants : labels.variantsApplied,
            lines: (onlyText ? variantLines : changedVariants).map((line) => line.text),
          })
        : null,

      // In the list, one line for where it is and what was said to it.
      inList &&
        React.createElement(
          "div",
          { className: "orbit-comment__foot" },
          React.createElement(PlaceTrail, {
            className: "orbit-comment__label",
            pagina,
            element: comment.label,
            component: comment.component,
          }),
          replyTotal > 0 &&
            React.createElement(
              "span",
              { className: cx("orbit-comment__replies", replies?.unseen && "orbit-comment__replies--unseen") },
              React.createElement(MessageSquareTextIcon, { size: 12 }),
              React.createElement("span", { "aria-hidden": true }, replyTotal),
              React.createElement(
                "span",
                { className: "orbit-sr-only" },
                replyTotal === 1 ? labels.replyCountOne : fill(labels.replyCount, { count: replyTotal }),
                replies?.unseen && `, ${labels.markerUnseen}`
              )
            )
        ),

      // With replies on, it is the first of them: in the thread, and in the count.
      showsAnswer
        ? React.createElement(
            "div",
            { className: "orbit-comment__reply" },
            React.createElement(
              "span",
              { className: "orbit-comment__reply-label" },
              labels.reply
            ),
            React.createElement(
              "span",
              { className: "orbit-comment__reply-text" },
              comment.antwoord
            )
          )
        : null,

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
