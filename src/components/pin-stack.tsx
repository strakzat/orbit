import React, { useEffect, useLayoutEffect, useRef } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { usePaged } from "../hooks/use-paged";
import { usePinMorph } from "../hooks/use-pin-morph";
import { useRowReplies } from "../hooks/use-row-replies";
import { cx } from "../utils/cx";
import { isOnPage } from "../utils/route-matching";
import { XIcon } from "../icons";
import { AnnotationCard } from "./annotation-card";
import { LOW_POPOVER, composerMax } from "./annotation-popover";
import { FeedbackRow } from "./feedback-row";
import { ThreadPage, panelThreadOf, type PanelThread } from "./thread-page";
import type { Annotation, Comment } from "../types";

/** One of the threads that share a spot: an annotation, or feedback by its first comment. */
export type StackItem =
  | { id: string; kind: "annotation"; annotation: Annotation }
  | { id: string; kind: "feedback"; comment: Comment; total: number; resolved: boolean };

// Its box grows and shrinks along with the pages' slide, and not after: a composer that grows with
// its text has its room at once.
const RESIZE_MS = 260;

interface PinStackPopoverProps {
  id: string;
  items: StackItem[];
  /** The thread that is open. Null is the list. */
  activeId: string | null;
  /** The pin it grows out of. */
  pinId: string;
  style: React.CSSProperties;
  onSelect: (id: string) => void;
  /** To the list, from a thread. */
  onBack: () => void;
  onClose: () => void;
}

const threadOf = (item: StackItem): PanelThread =>
  item.kind === "annotation"
    ? { kind: "annotation", annotation: item.annotation }
    : panelThreadOf(item.comment, item.id);

/**
 * What a stack of pins opens: a list of what is there, and the one you pick as the next page, as in
 * the panel. The box is as high as the page in view, so it grows or shrinks along with the slide.
 */
export function PinStackPopover({
  id,
  items,
  activeId,
  pinId,
  style,
  onSelect,
  onBack,
  onClose,
}: PinStackPopoverProps) {
  const { labels, language, unseenAnnotationIds, currentRoute, componentsOnPage, openThreadOnPage, threadIdOf } =
    useAnnotationsSafe();
  const replies = useRowReplies();
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLElement | null>(null);

  const active = items.find((i) => i.id === activeId);
  const { page: thread, isOpen, backRef, openerRef, open, back } = usePaged<PanelThread>(
    ref,
    active ? threadOf(active) : null
  );

  // The page follows the thread that is open, however it was opened: a row, or a link to it.
  const shownRef = useRef(active ? activeId : null);
  useEffect(() => {
    if (activeId === shownRef.current) return;
    if (active) open(threadOf(active), rowRef.current ?? document.body);
    else {
      // Opened on a thread, no row was clicked: Back goes to the row it would have been. Its
      // comment deleted, there is none, and the focus goes to the button that stays.
      const row = listRef.current?.querySelector<HTMLElement>(
        `[data-orbit-stack-item="${CSS.escape(shownRef.current ?? "")}"] button`
      );
      openerRef.current = row ?? listRef.current?.querySelector<HTMLElement>(".orbit-icon-button") ?? null;
      back();
    }
    shownRef.current = active ? activeId : null;
  }, [activeId, active, open, back, openerRef]);

  // As high as the page in view. Set before the first paint and before the morph measures it.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const page = isOpen ? threadRef.current : listRef.current;
      if (page) el.style.height = `${page.offsetHeight}px`;
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(fit);
    if (listRef.current) observer.observe(listRef.current);
    if (threadRef.current) observer.observe(threadRef.current);
    return () => observer.disconnect();
  }, [isOpen]);

  const wasOpen = useRef(isOpen);
  useLayoutEffect(() => {
    if (wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    const el = ref.current;
    el?.classList.add("orbit-stack--resizing");
    const timer = window.setTimeout(() => el?.classList.remove("orbit-stack--resizing"), RESIZE_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  usePinMorph(ref, pinId);

  const inThread = activeId !== null;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      // Spent here: during the tour it would end that too.
      event.preventDefault();
      if (inThread) onBack();
      else onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [inThread, onBack, onClose]);

  const room = typeof style.maxHeight === "number" ? style.maxHeight : 0;
  // Pins this close are nearly always on one thing, and then who says it tells them apart. Not always:
  // a component and its first instance share a corner. Then each row says what it is on.
  const places = new Set(items.map((i) => (i.kind === "feedback" ? i.comment.annotationId : undefined)));
  places.delete(undefined);
  const select = (item: StackItem) => (e: React.MouseEvent<HTMLElement>) => {
    rowRef.current = e.currentTarget;
    onSelect(item.id);
  };

  return React.createElement(
    "div",
    {
      id,
      ref,
      className: cx("orbit-root orbit-popover orbit-stack orbit-glass-pane", room < LOW_POPOVER && "orbit-stack--low"),
      style: {
        ...style,
        "--orbit-stack-max": `${room}px`,
        "--orbit-thread-composer-max": `${composerMax(room)}px`,
      } as React.CSSProperties,
      lang: language,
      role: "group",
      "aria-label": labels.stackTitle,
      onClick: (e: React.MouseEvent) => e.stopPropagation(),
    },

    React.createElement(
      "div",
      {
        ref: listRef,
        className: cx("orbit-panel__page", "orbit-panel__page--list", !isOpen && "orbit-panel__page--in"),
      },
      React.createElement(
        "div",
        { className: "orbit-variants__header" },
        React.createElement("h2", { className: "orbit-variants__heading" }, labels.stackTitle),
        React.createElement(
          "button",
          { type: "button", className: "orbit-icon-button", onClick: onClose, "aria-label": labels.close },
          React.createElement(XIcon, { size: 16 })
        )
      ),
      React.createElement(
        "div",
        { className: "orbit-list" },
        ...items.map((item) =>
          React.createElement(
            "div",
            { key: item.id, "data-orbit-stack-item": item.id },
            item.kind === "annotation"
              ? React.createElement(AnnotationCard, {
                  annotation: item.annotation,
                  isActive: false,
                  isHovered: false,
                  hidePage: true,
                  unseen: unseenAnnotationIds.has(item.id),
                  onSelect: select(item),
                })
              : React.createElement(FeedbackRow, {
                  comment: item.comment,
                  // With replies off, a thread is every comment on the element.
                  replies:
                    replies.get(item.comment.id) ??
                    (item.total > 1 ? { count: item.total - 1, unseen: 0 } : undefined),
                  hidePage: true,
                  here: places.size < 2,
                  isActive: false,
                  onSelect: select(item),
                })
          )
        )
      )
    ),

    React.createElement(
      "div",
      {
        ref: threadRef,
        className: cx("orbit-panel__page", "orbit-panel__page--thread", isOpen && "orbit-panel__page--in"),
      },
      thread &&
        React.createElement(ThreadPage, {
          key: thread.kind === "annotation" ? `a:${thread.annotation.id}` : `f:${thread.id}`,
          thread,
          onPin: true,
          backLabel: labels.stackTitle,
          backRef,
          onBack,
          onClose,
          onGone: onBack,
          onOpenInstance: (c: Comment) => {
            if (!c.annotationId) return;
            const elsewhere = c.pagina && !isOnPage(c, currentRoute, componentsOnPage);
            openThreadOnPage(threadIdOf(c), elsewhere ? c.pagina : undefined);
          },
        })
    )
  );
}
