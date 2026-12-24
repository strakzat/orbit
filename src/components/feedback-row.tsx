import React from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { fill } from "../labels";
import { MessageSquareTextIcon } from "../icons";
import { cx } from "../utils/cx";
import { useStableId } from "../utils/use-stable-id";
import { STATUS_SLUGS } from "../styles/tokens";
import { relativeTime } from "../utils/format";
import { elementTitle, isComponentWide, placeTrail } from "../utils/route-matching";
import { ComponentChip } from "./component-chip";
import { FailureText } from "./failure-text";
import { StatusIcon } from "./status-pill";
import { CommentVariants } from "./variants-chip";
import type { Comment } from "../types";

export interface RowReplies {
  count: number;
  /** How many of them the viewer hasn't read. */
  unseen: number;
}

interface FeedbackRowProps {
  comment: Comment;
  replies?: RowReplies;
  /** Leaves out which page it is on: the list is already of one page. */
  hidePage?: boolean;
  /** In a list of what is on one spot: who says it is the title, as they are all on the same thing. */
  here?: boolean;
  isActive: boolean;
  /** Opens its thread. Without an element there is none to open: then the row says it all. */
  onSelect?: (e: React.MouseEvent<HTMLElement>) => void;
  onHoverStart?: () => void;
  onHoverEnd?: () => void;
}

/** Feedback as a row of the panel's list: its status, what it is on, by whom, and a line or two of it. */
export function FeedbackRow({
  comment,
  replies,
  hidePage,
  here,
  isActive,
  onSelect,
  onHoverStart,
  onHoverEnd,
}: FeedbackRowProps) {
  const { labels } = useAnnotationsSafe();
  const id = useStableId("orbit-feedback-row");
  const wide = isComponentWide(comment);
  // On a whole component the label is only the instance it was given on.
  const element = wide ? "" : elementTitle(comment.label);
  const page = hidePage || wide ? "" : placeTrail(comment.pagina, "", labels.placeHome);
  const when =
    comment.delivery === "sending"
      ? labels.commentSending
      : comment.delivery === "failed"
        ? labels.commentNotSent
        : comment.aangemaakt && relativeTime(comment.aangemaakt, labels);

  // A row made by hand in Notion has no thread: the list is the only place to read it.
  const whole = !onSelect;
  // An old `Antwoord` is a reply too, also where replies are off. Not counted where it is written out.
  const count = (replies?.count ?? (comment.antwoord ? 1 : 0)) - (whole && comment.antwoord ? 1 : 0);
  const unseen = replies?.unseen ?? 0;
  const news = unseen === 1 ? labels.replyNewOne : fill(labels.replyNew, { count: unseen });
  // As the title reads: what is said to a screen reader is what can be said to voice control.
  const on = [comment.component, element].filter(Boolean).join(" ");
  const name = on && !here
    ? fill(labels.feedbackFromOn, { name: comment.auteur, label: on })
    : fill(labels.feedbackFrom, { name: comment.auteur });

  return React.createElement(
    "div",
    {
      className: cx(
        "orbit-comment",
        "orbit-comment--row",
        !whole && "orbit-comment--short",
        isActive && "orbit-comment--active"
      ),
      onMouseEnter: onHoverStart,
      onMouseLeave: onHoverEnd,
    },

    onSelect &&
      React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-comment__target",
          onClick: onSelect,
          "aria-expanded": isActive,
          // Two by one person on one element have the same name: what they say tells them apart.
          "aria-describedby": `${id}-meta ${id}-text`,
        },
        React.createElement("span", { className: "orbit-sr-only" }, unseen > 0 ? `${name}, ${news}` : name)
      ),

    React.createElement(
      "span",
      { className: "orbit-row__icon", "data-orbit-status": STATUS_SLUGS[comment.status] ?? "open" },
      React.createElement(StatusIcon, { status: comment.status, size: 16 }),
      React.createElement("span", { className: "orbit-sr-only" }, labels.status[comment.status] ?? comment.status)
    ),

    React.createElement(
      "div",
      { className: "orbit-comment__body" },
      React.createElement(
        "div",
        { className: "orbit-comment__head" },
        here ? React.createElement("span", { className: "orbit-comment__on" }, comment.auteur) : React.createElement(
          "span",
          { className: "orbit-comment__on", title: comment.label || undefined },
          comment.component &&
            React.createElement("span", { className: "orbit-sr-only" }, fill(labels.componentNamed, { name: comment.component })),
          comment.component &&
            React.createElement("span", { className: "orbit-place__chip", "aria-hidden": true }, React.createElement(ComponentChip, { name: comment.component })),
          (element || !comment.component) &&
            React.createElement("span", { className: "orbit-place__text" }, element || page || labels.viewFeedback)
        ),
        React.createElement("span", { id: `${id}-meta`, className: "orbit-meta" }, [!here && comment.auteur, when].filter(Boolean).join(" · "))
      ),
      React.createElement("div", { id: `${id}-text`, className: "orbit-comment__text" }, comment.comment),
      // The toast is gone after a while; why it wasn't sent stays here, and sending again is in the thread.
      comment.delivery === "failed" &&
        React.createElement(
          "p",
          { className: "orbit-comment__failure" },
          React.createElement(FailureText, { failure: comment.deliveryFailure })
        ),
      whole && React.createElement(CommentVariants, { varianten: comment.varianten }),
      (count > 0 || unseen > 0 || page) &&
        React.createElement(
          "div",
          { className: "orbit-comment__foot" },
          // New ones in words: a dot alone doesn't say what is new.
          unseen > 0
            ? React.createElement("span", { className: "orbit-comment__replies orbit-comment__replies--unseen" }, news)
            : count > 0 &&
                React.createElement(
                  "span",
                  { className: "orbit-comment__replies" },
                  React.createElement(MessageSquareTextIcon, { size: 12 }),
                  React.createElement("span", { "aria-hidden": true }, count),
                  React.createElement(
                    "span",
                    { className: "orbit-sr-only" },
                    count === 1 ? labels.replyCountOne : fill(labels.replyCount, { count })
                  )
                ),
          page && React.createElement("span", { className: "orbit-place__text", title: comment.pagina }, page)
        ),
      whole && comment.antwoord && React.createElement(OldAnswer, { text: comment.antwoord })
    )
  );
}

/** An old `Antwoord`, written out under its comment. */
export function OldAnswer({ text }: { text: string }) {
  const { labels } = useAnnotationsSafe();
  return React.createElement(
    "div",
    { className: "orbit-comment__reply" },
    React.createElement("span", { className: "orbit-comment__reply-label" }, labels.reply),
    React.createElement("span", { className: "orbit-comment__reply-text" }, text)
  );
}
