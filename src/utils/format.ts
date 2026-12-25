import { ANONYMOUS } from "../constants";
import { isStudio } from "../limits";
import type { AnnotationLabels } from "../types";

/** Small presentational formatters shared by the comment components. */

/** Initials for an avatar monogram: "E" for Elwin, "ED" for Elwin de Witte. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** The avatar colours, each a `--orbit-avatar-<name>-{bg,fg}` pair. Adding or moving one recolours everybody. */
export const AVATAR_COLORS = ["red", "orange", "yellow", "green", "teal", "blue", "violet", "pink"] as const;

// Without a name: Orbit's own, and what the server writes when there is none.
const NAMELESS = new Set(["", ANONYMOUS.toLowerCase(), "anoniem"]);

/**
 * The avatar colour of a name, the same in every browser, however it was cased or spaced.
 * Undefined, so grey, for nobody in particular.
 */
export function avatarColor(name: string): (typeof AVATAR_COLORS)[number] | undefined {
  const key = name.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();
  if (NAMELESS.has(key)) return undefined;
  if (isStudio(key)) return "blue";
  // FNV-1a, then folded: its low bits alone spread short names poorly.
  let hash = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 0x01000193);
  hash ^= hash >>> 15;
  return AVATAR_COLORS[(hash >>> 0) % AVATAR_COLORS.length];
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * A date as "15 Apr 2026", or the raw string if it will not parse. A bare
 * "2026-04-15" is read as a calendar date, not UTC midnight, so it does not
 * slip a day west of Greenwich. Months are spelled out by hand to keep the
 * output identical in every browser locale.
 */
export function formatDate(value: string): string {
  const bare = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  const date = bare ? new Date(+bare[1], +bare[2] - 1, +bare[3]) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

type TimeUnits = Pick<AnnotationLabels, "timeNow" | "timeMinutes" | "timeHours" | "timeDays">;

/**
 * A short relative time — "nu", "5m", "3u", "2d" in Dutch, the units from the labels —
 * falling back to a date once a comment is older than a week, and to the raw string if it
 * will not parse.
 */
export function relativeTime(iso: string, units: TimeUnits): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;

  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 45) return units.timeNow;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}${units.timeMinutes}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}${units.timeHours}`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days}${units.timeDays}`;
  return formatDate(iso);
}
