import React from "react";
import { STATUS_SLUGS } from "../styles/tokens";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import {
  StatusDeclinedIcon,
  StatusOpenIcon,
  StatusPendingIcon,
  StatusResolvedIcon,
  StatusReviewIcon,
} from "../icons";
import type { CommentStatus } from "../types";

const STATUS_ICONS: Record<CommentStatus, typeof StatusOpenIcon> = {
  "Open": StatusOpenIcon,
  "In behandeling": StatusPendingIcon,
  "In review": StatusReviewIcon,
  "Opgelost": StatusResolvedIcon,
  "Afgewezen": StatusDeclinedIcon,
};

/**
 * A status as an icon: in a tag, on a filter, and alone in front of a row. The server passes on what
 * Notion has, so a status someone added there can come by: it counts as open, and looks it.
 */
export function StatusIcon({ status, size }: { status: CommentStatus; size: number }) {
  return React.createElement(STATUS_ICONS[status] ?? StatusOpenIcon, { size });
}

/** A comment's status as a tag, in a thread. */
export function StatusPill({ status }: { status: CommentStatus }) {
  const { labels } = useAnnotationsSafe();
  return React.createElement(
    "span",
    { className: "orbit-status", "data-orbit-status": STATUS_SLUGS[status] ?? "open" },
    React.createElement(StatusIcon, { status, size: 12 }),
    labels.status[status] ?? status
  );
}
