import React from "react";
import { useAnnotations } from "../context/use-annotations";
import { useRememberedScroll, type ScrollMemory } from "../hooks/use-remembered-scroll";
import { fill } from "../labels";
import { CHANGE_SECTIONS, inlineParts, plainText, sectionEntries, type InlinePart } from "../utils/changelog";
import { cx } from "../utils/cx";
import { formatDate } from "../utils/format";
import { useStableId } from "../utils/use-stable-id";
import type { AnnotationLabels, OrbitRelease } from "../types";

/** Keep a Changelog's own sections in the viewer's language; any other as the project wrote it. */
function sectionTitle(title: string, labels: AnnotationLabels): string {
  const known = CHANGE_SECTIONS.find((s) => s.toLowerCase() === title.toLowerCase());
  return known ? labels[`changes${known}`] : title;
}

/** "2 added, 1 fixed". Changes without a section are just changes. */
function summary(release: OrbitRelease, labels: AnnotationLabels): string {
  return release.sections
    .map((section) => ({ title: section.title, count: sectionEntries(section).length }))
    .filter(({ count }) => count > 0)
    .map(({ title, count }) => {
      const plain = count === 1 ? labels.changesOne : labels.changes;
      return `${count} ${(title ? sectionTitle(title, labels) : plain).toLowerCase()}`;
    })
    .join(", ");
}

/** A list of changes; nothing for none, as a section may have only groups. */
function changeList(entries: string[]): React.ReactNode {
  if (entries.length === 0) return null;
  return React.createElement(
    "ul",
    { className: "orbit-changes__list" },
    ...entries.map((entry, key) =>
      React.createElement("li", { key, className: "orbit-changes__item" }, ...inline(inlineParts(entry)))
    )
  );
}

/** React elements, never HTML: a changelog is text, whatever is in it. */
function inline(parts: InlinePart[]): React.ReactNode[] {
  return parts.map((part, key) => {
    switch (part.type) {
      case "text":
        return part.text;
      case "code":
        return React.createElement("code", { key, className: "orbit-changes__code" }, part.text);
      case "bold":
        return React.createElement("strong", { key, className: "orbit-changes__bold" }, ...inline(part.parts));
      case "link":
        return React.createElement(
          "a",
          { key, className: "orbit-changes__link", href: part.href, target: "_blank", rel: "noopener noreferrer" },
          ...inline(part.parts)
        );
    }
  });
}

interface ReleaseCardProps {
  release: OrbitRelease;
  isNew: boolean;
  /** Read beside the list. */
  isActive?: boolean;
  onOpen: (e: React.MouseEvent<HTMLElement>) => void;
}

/** A version in the list: what is new in it, in a line. */
export function ReleaseCard({ release, isNew, isActive, onOpen }: ReleaseCardProps) {
  const { labels } = useAnnotations();
  const id = useStableId("orbit-release");
  return React.createElement(
    "div",
    { className: cx("orbit-card", isActive && "orbit-card--active") },
    React.createElement("button", {
      type: "button",
      className: "orbit-card__target",
      // What Back focuses after a version the pane opened on.
      "data-orbit-release": release.version,
      onClick: onOpen,
      "aria-labelledby": isNew ? `${id}-title ${id}-new` : `${id}-title`,
      "aria-describedby": `${id}-foot`,
    }),
    React.createElement(
      "div",
      { className: "orbit-card__head" },
      React.createElement(
        "span",
        { className: "orbit-card__title", id: `${id}-title` },
        fill(labels.changesVersion, { version: release.version })
      ),
      isNew && React.createElement("span", { className: "orbit-changes__new", id: `${id}-new` }, labels.changesNew)
    ),
    React.createElement(
      "p",
      { className: "orbit-card__body orbit-changes__preview" },
      plainText(release.sections.map(sectionEntries).find((entries) => entries.length > 0)?.[0] ?? "")
    ),
    React.createElement(
      "div",
      { className: "orbit-card__foot", id: `${id}-foot` },
      React.createElement("span", null, summary(release, labels)),
      release.date && React.createElement("span", { className: "orbit-meta" }, formatDate(release.date))
    )
  );
}

/** A version, all of it: a scroller of its own, which opens where it was left. */
export function ReleasePage({ release, memory }: { release: OrbitRelease; memory: ScrollMemory }) {
  const { labels } = useAnnotations();
  const titleId = useStableId("orbit-changes-page");
  const scroll = useRememberedScroll<HTMLDivElement>(memory);
  return React.createElement(
    "div",
    {
      ref: scroll.ref,
      onScroll: scroll.onScroll,
      className: "orbit-thread-page orbit-changes__page",
      role: "region",
      "aria-labelledby": titleId,
      // A long version scrolls with the arrow keys too.
      tabIndex: 0,
    },
    React.createElement(
      "div",
      { className: "orbit-changes__head" },
      React.createElement(
        "h3",
        { id: titleId, className: "orbit-changes__version" },
        fill(labels.changesVersion, { version: release.version })
      ),
      release.date && React.createElement("p", { className: "orbit-changes__date" }, formatDate(release.date))
    ),
    ...release.sections.filter((s) => sectionEntries(s).length > 0).map((section) =>
      React.createElement(
        "section",
        { key: section.title, className: "orbit-changes__section" },
        section.title
          ? React.createElement(
              "h4",
              { className: "orbit-changes__title" },
              sectionTitle(section.title, labels)
            )
          : null,
        changeList(section.entries),
        ...(section.groups ?? [])
          .filter((g) => g.entries.length > 0)
          .map((g, key) =>
            React.createElement(
              "div",
              { key, className: "orbit-changes__group" },
              React.createElement("h5", { className: "orbit-changes__group-title" }, ...inline(inlineParts(g.title))),
              changeList(g.entries)
            )
          )
      )
    )
  );
}
