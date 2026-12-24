import React, { useEffect, useRef } from "react";
import { cx } from "../utils/cx";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { formatDate } from "../utils/format";
import { TypeBadge } from "./type-badge";
import { CommentThread, ThreadComment } from "./comment-thread";
import { CommentForm } from "./comment-form";
import { usePinMorph } from "../hooks/use-pin-morph";
import { MessageSquareTextIcon, XIcon } from "../icons";
import { useReply } from "../hooks/use-reply";
import { fill } from "../labels";
import type { Annotation, Comment } from "../types";

interface AnnotationPopoverProps {
  /** A section between the comments and the composer. */
  extra?: React.ReactNode;
  /** Referenced by the trigger's aria-controls. */
  id: string;
  annotation?: Annotation;
  /** The one comment this thread is about, with `comments.replies` on: the rest replies to it. */
  about?: Comment;
  /** Rendered above the annotation section; the inspector puts its element label here. */
  header?: React.ReactNode;
  showComments: boolean;
  comments: Comment[];
  isLoading: boolean;
  error: string | null;
  onSubmit: (data: { auteur: string; comment: string }) => Promise<void>;
  onClose: () => void;
  /** Runtime placement from popover-position.ts. */
  style?: React.CSSProperties;
  variant?: "marker" | "inspector";
  extraProps?: Record<string, string>;
  /** The pin that opened it (`data-orbit-pin`): it grows out of that pin, and back into it. */
  pinId?: string;
}

/**
 * The panel that opens off an annotation marker. One implementation for the wrapped
 * markers, the auto-discovered markers and the inspector — they had drifted into
 * three different radii, paddings and shadows for the same thing.
 */
export function AnnotationPopover({
  extra,
  id,
  annotation,
  about,
  header,
  showComments,
  comments,
  isLoading,
  error,
  onSubmit,
  onClose,
  style,
  variant = "marker",
  extraProps,
  pinId,
}: AnnotationPopoverProps) {
  const { labels, language } = useAnnotationsSafe();
  const ref = useRef<HTMLDivElement>(null);
  usePinMorph(ref, pinId);
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      // Handled already: by a tooltip, the emoji or a dialog in it. With React's root on the document,
      // as in Next.js, they can't stop the key from getting here.
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  return React.createElement(
    "div",
    {
      id,
      ref,
      className: cx(
        "orbit-root",
        "orbit-popover",
        "orbit-glass-pane",
        // Opened from a pin, it morphs out of the pin instead (usePinMorph).
        !pinId && "orbit-animate-in",
        variant === "inspector" && "orbit-popover--inspector"
      ),
      style,
      lang: language,
      role: "group",
      "aria-label": annotation ? annotation.title : labels.viewFeedback,
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
      ...extraProps,
    },

    // Every popover carries its own close button, top-right, so it is dismissable by
    // click as well as by Escape or re-clicking the pin.
    React.createElement(
      "button",
      {
        type: "button",
        className: "orbit-icon-button orbit-popover__close",
        onClick: onClose,
        "aria-label": labels.close,
      },
      React.createElement(XIcon, { size: 16 })
    ),

    React.createElement(ThreadSections, {
      draftKey: pinId,
      annotation,
      about,
      header,
      showComments,
      comments,
      isLoading,
      error,
      onSubmit,
      extra,
    })
  );
}

type ThreadSectionsProps = Pick<
  AnnotationPopoverProps,
  "annotation" | "about" | "header" | "extra" | "showComments" | "comments" | "isLoading" | "error" | "onSubmit"
> & {
  /** What is typed in the composer and not sent is kept under this: the thread's id. */
  draftKey?: string;
};

/**
 * What a thread is: the one thing it is about, an annotation or a comment, what was said to it in one
 * list, and the composer that adds to that list. The popover on the page and the thread page in the
 * panel both show it. Without `comments.replies` nothing can be said to a comment: then the list is
 * the comments on the element, and the composer adds another.
 */
export function ThreadSections({
  annotation,
  about,
  header,
  showComments,
  comments,
  isLoading,
  error,
  onSubmit,
  extra,
  draftKey,
}: ThreadSectionsProps) {
  const { labels, commentsConfig, tourStep, announce } = useAnnotationsSafe();
  const headRef = useRef<HTMLDivElement>(null);
  // What the thread is about always stays; the list goes with its last reply.
  const focusHead = () => headRef.current?.focus();
  const sendReply = useReply();
  const withReplies = !!commentsConfig?.replies;
  const type = annotation?.type ?? "documentation";
  const count = comments.length;
  // A comment is already here; an annotation's replies may still be on their way.
  const isEmpty = !comments.some((c) => c.id !== about?.id || c.antwoord) && (!!about || (!isLoading && !error));
  // A reply hangs on the API's id: there is none until the comment is sent.
  const canReply = !about?.delivery || about.delivery === "sent";
  const name = about ? about.auteur : annotation?.title;

  const composer = React.createElement(
    "div",
    { className: "orbit-popover__section orbit-popover__compose" },
    React.createElement(CommentForm, {
      key: draftKey,
      draftKey: draftKey && `thread:${draftKey}`,
      ...(withReplies
        ? {
            placeholder: labels.replyPlaceholder,
            label: name ? fill(labels.replyActionTo, { name }) : undefined,
            onSubmit: async (data: { auteur: string; comment: string }) => {
              if (about) sendReply(about, data);
              else await onSubmit(data);
              if (tourStep === null) announce(labels.replyPlaced);
            },
          }
        : { onSubmit }),
    })
  );

  return React.createElement(
    React.Fragment,
    null,
    about
      ? React.createElement(
          "div",
          { ref: headRef, tabIndex: -1, className: "orbit-popover__section orbit-popover__about" },
          header,
          React.createElement(ThreadComment, { comment: about, onDeleted: focusHead })
        )
      : header && React.createElement("div", { className: "orbit-popover__section" }, header),

    annotation &&
      React.createElement(
        "div",
        { ref: headRef, tabIndex: -1, className: "orbit-popover__section orbit-popover__about" },
        React.createElement(TypeBadge, { type }),
        React.createElement("div", { className: "orbit-popover__title" }, annotation.title),
        React.createElement("div", { className: "orbit-popover__body" }, annotation.body),
        React.createElement(
          "div",
          { className: "orbit-popover__meta" },
          `${annotation.author} · ${formatDate(annotation.date)}`
        )
      ),

    showComments &&
      !(withReplies && isEmpty) &&
      React.createElement(
        "div",
        { className: "orbit-popover__section" },
        !withReplies &&
          React.createElement(
            "div",
            { className: "orbit-section-heading" },
            React.createElement(MessageSquareTextIcon, { size: 12 }),
            labels.viewFeedback,
            count > 0 && React.createElement("span", { className: "orbit-count" }, count)
          ),
        React.createElement(CommentThread, { comments, isLoading, error, headId: about?.id, onDeleted: withReplies && (about || annotation) ? focusHead : undefined })
      ),

    // The composer is under a divider like the other sections: part of the thread, not a field
    // floating in it. A reply goes right under the replies, so there it comes before the rest.
    ...(withReplies ? [showComments && canReply && composer, extra] : [extra, showComments && composer])
  );
}
