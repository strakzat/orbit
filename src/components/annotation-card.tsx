import React from "react";
import { cx } from "../utils/cx";
import { formatDate } from "../utils/format";
import { TYPE_ICONS } from "../constants";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { placeTrail } from "../utils/route-matching";
import { useStableId } from "../utils/use-stable-id";
import type { Annotation } from "../types";

interface AnnotationCardProps {
  annotation: Annotation;
  /** This annotation's popover is open on the page. */
  isActive: boolean;
  /** Set when the marker for this annotation is hovered out on the page. */
  isHovered: boolean;
  /** Leaves out which page it is on: the list is already of one page. */
  hidePage?: boolean;
  /** Its thread has something the viewer hasn't read. */
  unseen?: boolean;
  /** How much feedback it has, in words. */
  feedback?: string;
  onSelect: (e: React.MouseEvent<HTMLElement>) => void;
  onHoverStart?: (id: string) => void;
  onHoverEnd?: () => void;
}

/** An annotation as a row of the panel's list: enough to know it by. Its thread has the rest. */
export function AnnotationCard({
  annotation,
  isActive,
  isHovered,
  hidePage,
  unseen,
  feedback,
  onSelect,
  onHoverStart,
  onHoverEnd,
}: AnnotationCardProps) {
  const { labels } = useAnnotationsSafe();
  const titleId = useStableId("orbit-card-title");
  const type = annotation.type ?? "documentation";
  const Icon = TYPE_ICONS[type];
  // The query stays, unlike on a comment: in a target it is part of the route ("?panel=planning").
  const query = annotation.target.split("?")[1];
  const place =
    !hidePage && annotation.target !== "global"
      ? placeTrail(annotation.target, query ? `?${query}` : "", labels.placeHome)
      : "";

  return React.createElement(
    "div",
    {
      className: cx(
        "orbit-card",
        "orbit-card--row",
        isHovered && "orbit-card--hovered",
        isActive && "orbit-card--active"
      ),
      onMouseEnter: () => onHoverStart?.(annotation.id),
      onMouseLeave: onHoverEnd,
    },

    // It borrows its name from the visible title rather than repeating it, and says the type, which
    // is only an icon here: the one on its pin.
    React.createElement("button", {
      type: "button",
      className: "orbit-card__target",
      onClick: onSelect,
      "aria-labelledby": `${titleId} ${titleId}-type${unseen ? ` ${titleId}-new` : ""}`,
      "aria-expanded": isActive,
    }),

    React.createElement(
      "span",
      { className: "orbit-row__icon", "data-orbit-type": type },
      React.createElement(Icon, { size: 16 }),
      React.createElement("span", { id: `${titleId}-type`, className: "orbit-sr-only" }, type)
    ),

    React.createElement(
      "div",
      { className: "orbit-card__main" },
      React.createElement(
        "div",
        { className: "orbit-card__head" },
        React.createElement("span", { className: "orbit-card__title", id: titleId }, annotation.title),
        React.createElement(
          "span",
          { className: "orbit-meta" },
          `${annotation.author} · ${formatDate(annotation.date)}`
        )
      ),
      React.createElement("p", { className: "orbit-card__body" }, annotation.body),
      feedback && React.createElement("div", { className: "orbit-card__foot" }, feedback),
      unseen &&
        React.createElement(
          "div",
          { className: "orbit-card__foot" },
          React.createElement(
            "span",
            { id: `${titleId}-new`, className: "orbit-comment__replies orbit-comment__replies--unseen" },
            labels.markerUnseen.charAt(0).toUpperCase() + labels.markerUnseen.slice(1)
          )
        ),
      place &&
        React.createElement(
          "div",
          { className: "orbit-card__foot", title: annotation.target },
          React.createElement("span", { className: "orbit-place__text" }, place)
        )
    )
  );
}
