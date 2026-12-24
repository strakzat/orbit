import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { useComments } from "../hooks/use-comments";
import { useAnnotationStyles } from "../styles/inject";
import { useStableId } from "../utils/use-stable-id";
import { pickArea } from "../utils/pick-element";
import { getPinPopoverStyle } from "../utils/popover-position";
import { isComponentWide, isOnPage, matchRoute } from "../utils/route-matching";
import { hasPin } from "../utils/send-failure";
import { answerId, isOpen } from "../utils/threads";
import { fill } from "../labels";
import { initials } from "../utils/format";
import { ANONYMOUS } from "../constants";
import { MarkerBadge } from "./marker-badge";
import { AnnotationPopover } from "./annotation-popover";
import { InstanceComments } from "./instance-comments";
import { PlaceTrail } from "./place-trail";
import {
  BADGE_SIZE,
  CORNER_TAIL,
  POPOVER_MAX_HEIGHT,
  STACK_BEHIND,
  STACK_REACH,
  STACK_STEP,
  BADGE_GAP,
  pinBoxAtCorner,
  pinOnCorner,
  unplacedBadgeRect,
  type PinTail,
} from "./marker-geometry";
import { markerElement, outOfArea, sameRect, unplacedAnnotationIds, wrapperElement } from "./marker-placement";
import { PinStackPopover, type StackItem } from "./pin-stack";
import type { Comment, MarkerPosition } from "../types";

// The pins are measured again after a thread closes; by then they have been.
const SETTLE_MS = 80;

interface FeedbackBadgeInfo {
  /** By `threadIdOf`: one comment, or with replies off everything on the element. */
  threadId: string;
  annotationId: string;
  label: string;
  rect: DOMRect;
  openCount: number;
  totalCount: number;
  allResolved: boolean;
  /** Beside an AnnotationMarker's pin that has no annotation to list, so there is no stack. */
  beside: boolean;
  /** The element is gone; parked in the unplaced column instead. */
  unplaced: boolean;
  /** Feedback on a component: its name. */
  component?: string;
  /** Who started the thread: the first comment's author. */
  author: string;
  /** That comment, for the row in a stack's list. */
  first: Comment;
}

/** The pins that share a spot, drawn as one. */
interface StackInfo {
  /** Annotations first, then feedback, the oldest on top. */
  items: StackItem[];
  /** The element of the first: the stack is on its corner. */
  rect: DOMRect;
  /** The corner an AnnotationMarker's `position` asks for. */
  corner?: MarkerPosition;
  /** Beside the pin of a wrapper that has no annotation to list. */
  beside?: boolean;
}

const sameItem = (a: StackItem, b: StackItem) =>
  a.id === b.id &&
  (a.kind === "annotation"
    ? b.kind === "annotation" && a.annotation === b.annotation
    : b.kind === "feedback" && a.comment === b.comment && a.total === b.total && a.resolved === b.resolved);

const sameStack = (a: StackInfo, b: StackInfo) =>
  a.corner === b.corner &&
  a.beside === b.beside &&
  sameRect(a.rect, b.rect) &&
  a.items.length === b.items.length &&
  a.items.every((item, i) => sameItem(item, b.items[i]));

/** Over the element, so it doesn't read as the neighbour's, and without a tail. */
const besidePin = ({ left, top, tail }: { left: number; top: number; tail: PinTail }) => ({
  left: left + (tail.endsWith("left") ? -BADGE_GAP : BADGE_GAP),
  top,
});

/** The spot a pin points at. */
function spotOf({ rect, corner = "top-right" }: { rect: DOMRect; corner?: MarkerPosition }) {
  return { x: corner.endsWith("right") ? rect.right : rect.left, y: corner.startsWith("top") ? rect.top : rect.bottom };
}

function stackPin({ items, rect, corner, beside }: StackInfo): { left: number; top: number; tail?: PinTail } {
  if (!corner) {
    const pin = pinOnCorner(rect, Math.min(items.length - 1, STACK_BEHIND) * STACK_STEP);
    return beside ? besidePin(pin) : pin;
  }
  const { left, top } = pinBoxAtCorner(rect, corner);
  return { left, top, tail: CORNER_TAIL[corner] };
}

const sameBadge = (a: FeedbackBadgeInfo, b: FeedbackBadgeInfo) =>
  a.threadId === b.threadId &&
  a.annotationId === b.annotationId &&
  a.label === b.label &&
  a.openCount === b.openCount &&
  a.totalCount === b.totalCount &&
  a.allResolved === b.allResolved &&
  a.beside === b.beside &&
  a.unplaced === b.unplaced &&
  a.component === b.component &&
  a.author === b.author &&
  a.first === b.first &&
  sameRect(a.rect, b.rect);

/** On its element's corner, or parked without a tail. */
function pinFor(badge: FeedbackBadgeInfo): { left: number; top: number; tail?: PinTail } {
  if (badge.unplaced) return { left: badge.rect.left, top: badge.rect.top };
  const pin = pinOnCorner(badge.rect);
  return badge.beside ? besidePin(pin) : pin;
}

/**
 * Renders floating feedback badges on DOM elements that have comments, and the stacks: pins that
 * would lie on each other, annotations included, are one pin that opens a list of them.
 * A comment in an annotation's own thread has no pin here: the annotation's says it.
 */
export function FeedbackMarkers() {
  useAnnotationStyles();

  const {
    annotationMode,
    inspectorActive,
    panelExpanded,
    allComments,
    allReplies,
    unseenReplyIds,
    allAnnotations,
    commentsConfig,
    setActiveAnnotationId,
    activeAnnotationId,
    currentRoute,
    registeredMarkerIds,
    componentsOnPage,
    showResolvedPins,
    labels,
    openThreadOnPage,
    threadIdOf,
    unseenAnnotationIds,
    openStack,
    showStack,
    setStackedIds,
  } = useAnnotationsSafe();

  const [badges, setBadges] = useState<FeedbackBadgeInfo[]>([]);
  const [stacks, setStacks] = useState<StackInfo[]>([]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const popoverId = useStableId("orbit-feedback-popover");
  const stackId = useStableId("orbit-pin-stack");

  // Not while picking: the spotlight is about the one element feedback goes on.
  const showMarkers = mounted && annotationMode && !inspectorActive && !panelExpanded;

  const activeBadge = activeAnnotationId
    ? badges.find((b) => b.threadId === activeAnnotationId)
    : undefined;

  // The stack that is open: the one with the open thread in it, else the one that shows its list.
  const holdsActive = stacks.find((s) => s.items.some((i) => i.id === activeAnnotationId));
  // Picked from a list and gone since, deleted: back to that list.
  const pickGone =
    !!openStack &&
    activeAnnotationId !== null &&
    !holdsActive &&
    !allComments.some((c) => threadIdOf(c) === activeAnnotationId) &&
    !allAnnotations.some((a) => a.id === activeAnnotationId);
  const shownStack =
    holdsActive ??
    (openStack && (activeAnnotationId === null || pickGone)
      ? stacks.find((s) => s.items.some((i) => openStack.includes(i.id)))
      : undefined);
  useEffect(() => {
    if (pickGone && openStack) showStack(openStack);
  }, [pickGone, openStack, showStack]);
  // It stays the same popover when the pin on top goes, or another joins.
  const shownRef = useRef<{ pinId: string; ids: string[] } | null>(null);
  if (!shownStack) shownRef.current = null;
  else {
    const ids = shownStack.items.map((i) => i.id);
    const same = shownRef.current?.ids.some((id) => ids.includes(id));
    shownRef.current = { pinId: same ? shownRef.current!.pinId : ids[0], ids };
  }

  const { comments, isLoading, error, submitComment } = useComments({
    apiBase: commentsConfig?.apiBase ?? "",
    project: commentsConfig?.project ?? "",
    annotationId: activeBadge?.annotationId ?? "",
    threadId: activeBadge?.threadId,
    label: activeBadge?.label ?? "",
    enabled: !!commentsConfig && !!activeBadge,
    component: activeBadge?.component,
  });

  // The comment the open thread is about. Deleted, its pin and thread go: the focus goes to the
  // panel's button, or it would be at the top of the project's page.
  const withReplies = !!commentsConfig?.replies;
  const about =
    withReplies && activeAnnotationId
      ? allComments.find((c) => threadIdOf(c) === activeAnnotationId)
      : undefined;
  const aboutRef = useRef<string | null>(null);
  useEffect(() => {
    // In a stack it goes back to the list instead (PinStackPopover).
    if (shownStack) aboutRef.current = null;
    else if (about) aboutRef.current = activeAnnotationId;
    else if (activeAnnotationId && aboutRef.current === activeAnnotationId) {
      aboutRef.current = null;
      setActiveAnnotationId(null);
      // Unless the viewer is somewhere else: someone else can have deleted it.
      if (!document.activeElement || document.activeElement === document.body) {
        document.querySelector<HTMLElement>('[data-annotation-button="feedback"]')?.focus();
      }
    }
  }, [about, shownStack, activeAnnotationId, setActiveAnnotationId]);

  // Its list open and nothing left in it: the last was deleted, or its element is gone.
  const listGone = showMarkers && !!openStack && activeAnnotationId === null && !shownStack;
  useEffect(() => {
    if (!listGone) return;
    setActiveAnnotationId(null);
    if (!document.activeElement || document.activeElement === document.body) {
      document.querySelector<HTMLElement>('[data-annotation-button="feedback"]')?.focus();
    }
  }, [listGone, setActiveAnnotationId]);

  // A thread opened from a pin of its own stays that when a pin joins it: a comment that comes in
  // must not swap the popover someone is typing in for another.
  const aloneRef = useRef<{ id: string; alone: boolean } | null>(null);

  const updateBadges = useCallback(() => {
    if (!showMarkers) {
      setBadges([]);
      setStacks([]);
      setStackedIds([]);
      return;
    }

    // An annotation's own thread is on its pin, wrapped (AnnotationMarker) or found
    // (AutoAnnotationMarkers): a dot there says what is unread, not a second badge here.
    const pinned = new Set(registeredMarkerIds);
    for (const a of allAnnotations) {
      if (a.target === "global" || matchRoute(a.target, currentRoute)) pinned.add(a.id);
    }

    // Whatever is open stays, also scrolled out of the frame, or resolved and read since.
    const isShown = (id: string) => id === activeAnnotationId || !!openStack?.includes(id);

    // A pin per thread, filtering to current page only
    const grouped = new Map<string, Comment[]>();
    for (const c of allComments) {
      if (!c.annotationId || pinned.has(c.annotationId)) continue;
      // Failed: no pin, unless its thread is open. It doesn't vanish from under the viewer.
      const threadId = threadIdOf(c);
      if (!hasPin(c) && !isShown(threadId)) continue;
      // Feedback on a component goes wherever the component is; the rest stays on its page.
      if (!isComponentWide(c) && !c.pagina && !isShown(threadId)) continue;
      if (!isOnPage(c, currentRoute, componentsOnPage)) continue;
      const list = grouped.get(threadId) || [];
      list.push(c);
      grouped.set(threadId, list);
    }

    const area = pickArea();

    // Every pin on this page, the annotations' too: only here do both meet.
    const placed: (Omit<StackInfo, "items"> & { item: StackItem })[] = [];
    const seen = new Set<string>();
    for (const annotation of allAnnotations) {
      const { id } = annotation;
      // Wrapped, its pin is on the wrapper, whatever element or route it names.
      const wrapped = registeredMarkerIds.has(id);
      const here = wrapped || annotation.target === "global" || matchRoute(annotation.target, currentRoute);
      if (seen.has(id) || !here) continue;
      seen.add(id);
      const el = wrapped ? wrapperElement(id) : markerElement(annotation.elementId || id);
      const rect = el?.getBoundingClientRect();
      if (!el || !rect || (!isShown(id) && outOfArea(rect, area))) continue;
      const corner = wrapped ? ((el.getAttribute("data-orbit-corner") as MarkerPosition | null) ?? undefined) : undefined;
      placed.push({ item: { id, kind: "annotation", annotation }, rect, corner });
    }
    // A wrapper without an annotation has a pin too, but nothing to list.
    const bare: { x: number; y: number }[] = [];
    for (const id of registeredMarkerIds) {
      const el = seen.has(id) ? null : wrapperElement(id);
      if (!el) continue;
      const corner = (el.getAttribute("data-orbit-corner") as MarkerPosition | null) ?? undefined;
      bare.push(spotOf({ rect: el.getBoundingClientRect(), corner }));
    }
    const near = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y) < STACK_REACH;

    // The unplaced column starts below whatever AutoAnnotationMarkers parked there.
    let slot = unplacedAnnotationIds(allAnnotations, registeredMarkerIds, currentRoute)
      .length;

    const newBadges: FeedbackBadgeInfo[] = [];
    // Oldest first: a new comment goes under the ones before it.
    const oldestFirst = Array.from(grouped).sort(([, a], [, b]) => a[0].aangemaakt.localeCompare(b[0].aangemaakt));
    for (const [threadId, comments] of oldestFirst) {
      const annotationId = comments[0].annotationId!;
      const el = markerElement(annotationId, comments[0]?.label);
      const component = comments.find((c) => c.component)?.component;
      // A component's pin is on its first instance. With none here (yet), there is none: parked,
      // it would sit in the corner of every page.
      if (!el && comments.some(isComponentWide)) continue;
      const openCount = comments.filter((c) => isOpen(c.status)).length;
      // Done is done, if the viewer says so: no pin, and no place in the column either. Unless it's
      // open: a component's thread can open one of its instances, whatever its pin would be.
      // And unless someone replied since: "it still happens" must not land out of sight.
      const news = allReplies.some((c) => threadIdOf(c) === threadId && unseenReplyIds.has(c.id));
      if (openCount === 0 && !showResolvedPins && !news && !isShown(threadId)) continue;
      // An open thread stays: it follows its pin to the edge of the frame.
      if (el && !isShown(threadId) && outOfArea(el.getBoundingClientRect(), area)) continue;
      // The thread's first comment, whatever order the API gave them in.
      const first = comments
        .reduce((a, b) => (a.aangemaakt <= b.aangemaakt ? a : b));

      const rect = el ? el.getBoundingClientRect() : unplacedBadgeRect(slot++);
      newBadges.push({
        threadId,
        annotationId,
        label: comments[0]?.label ?? annotationId,
        // Feedback on an element that no longer exists still has to be reachable,
        // so it is parked rather than dropped.
        rect,
        beside: !!el && bare.some((spot) => near(spot, spotOf({ rect }))),
        openCount,
        totalCount: comments.length,
        allResolved: openCount === 0,
        unplaced: !el,
        component,
        author: first.auteur,
        first,
      });
      if (!el) continue;
      const item: StackItem = {
        id: threadId,
        kind: "feedback",
        comment: first,
        total: comments.length,
        resolved: openCount === 0,
      };
      placed.push({ item, rect });
    }

    // By the spots they point at, not by where the pins end up: those turn around at the window's
    // edge, and a stack would fall apart while scrolling.
    const groups: StackInfo[] = [];
    for (const { item, rect, corner } of placed) {
      const group = groups.find((g) => near(spotOf(g), spotOf({ rect, corner })));
      if (group) group.items.push(item);
      else groups.push({ items: [item], rect, corner });
    }
    if (activeAnnotationId === null) aloneRef.current = null;
    else if (aloneRef.current?.id !== activeAnnotationId) {
      const group = groups.find((g) => g.items.some((i) => i.id === activeAnnotationId));
      if (group) aloneRef.current = { id: activeAnnotationId, alone: group.items.length === 1 && !openStack };
    }
    const alone = aloneRef.current?.alone ? aloneRef.current.id : null;
    // One left in a list that is open is still that list.
    const newStacks = groups
      .map((g) => ({
        ...g,
        items: g.items.filter((i) => i.id !== alone),
        beside: !g.corner && bare.some((spot) => near(spot, spotOf(g))),
      }))
      .filter((g) => g.items.length > 1 || (!!openStack && g.items.some((i) => openStack.includes(i.id))));
    setStacks((prev) =>
      prev.length === newStacks.length && prev.every((s, i) => sameStack(s, newStacks[i])) ? prev : newStacks
    );
    setStackedIds(newStacks.flatMap((s) => s.items.map((i) => i.id)));
    const inStack = new Set(newStacks.flatMap((s) => s.items.map((i) => i.id)));
    const single = newBadges.filter((b) => !inStack.has(b.threadId));

    // Unchanged is no render: the observer below would otherwise run on every commit.
    setBadges((prev) =>
      prev.length === single.length && prev.every((b, i) => sameBadge(b, single[i])) ? prev : single
    );
  }, [
    allComments,
    allReplies,
    unseenReplyIds,
    allAnnotations,
    registeredMarkerIds,
    openStack,
    setStackedIds,
    showMarkers,
    currentRoute,
    componentsOnPage,
    showResolvedPins,
    activeAnnotationId,
    threadIdOf,
  ]);

  // Update positions on mount, scroll, resize, and when comments change
  useEffect(() => {
    if (!showMarkers) return;
    updateBadges();

    window.addEventListener("scroll", updateBadges, true);
    window.addEventListener("resize", updateBadges);

    // The page renders after the route changes: without this its pins stay parked until a scroll.
    let rafId = 0;
    const observer = new MutationObserver(() => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updateBadges);
    });
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      window.removeEventListener("scroll", updateBadges, true);
      window.removeEventListener("resize", updateBadges);
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [showMarkers, updateBadges]);

  const close = useCallback(() => {
    setActiveAnnotationId(null);
    document
      .querySelector<HTMLElement>(`button.orbit-marker[aria-controls="${popoverId}"]`)
      ?.focus();
  }, [setActiveAnnotationId, popoverId]);

  // Closed, the pin that opened it can be another a moment later: a stack loses or gains one, or falls
  // apart. The focus was on it, and goes to the pin that has the thread now.
  const stacksRef = useRef(stacks);
  stacksRef.current = stacks;
  const openIds = [...(activeAnnotationId ? [activeAnnotationId] : []), ...(shownRef.current?.ids ?? [])];
  const lastOpenRef = useRef<string[]>([]);
  if (openIds.length) lastOpenRef.current = openIds;
  const isOpenNow = openIds.length > 0;
  useEffect(() => {
    if (isOpenNow || !lastOpenRef.current.length) return;
    const ids = lastOpenRef.current;
    lastOpenRef.current = [];
    const focused = document.activeElement;
    if (focused && focused !== document.body && !focused.matches(".orbit-marker")) return;
    const timer = window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      for (const id of ids) {
        const stack = stacksRef.current.find((s) => s.items.some((item) => item.id === id));
        const pin = document.querySelector<HTMLElement>(
          `button.orbit-marker[data-orbit-pin="${CSS.escape(stack ? stack.items[0].id : id)}"]`
        );
        if (pin) return pin.focus();
      }
    }, SETTLE_MS);
    return () => window.clearTimeout(timer);
  }, [isOpenNow]);

  const closeStack = useCallback(() => {
    setActiveAnnotationId(null);
    document.querySelector<HTMLElement>(`button.orbit-marker[aria-controls="${stackId}"]`)?.focus();
  }, [setActiveAnnotationId, stackId]);

  if (!showMarkers || badges.length + stacks.length === 0) return null;

  const elements: React.ReactElement[] = [];

  // Threads with a reply the viewer has not read: a dot on the pin, as on an annotation's.
  const unseenThreads = new Set<string>();
  if (unseenReplyIds.size) {
    for (const c of allReplies) if (unseenReplyIds.has(c.id)) unseenThreads.add(threadIdOf(c));
    for (const c of allComments) if (unseenReplyIds.has(answerId(c.id))) unseenThreads.add(threadIdOf(c));
  }

  for (const badge of badges) {
    const isActive = activeAnnotationId === badge.threadId;
    const { left, top, tail } = pinFor(badge);

    elements.push(
      React.createElement(MarkerBadge, {
        key: badge.threadId,
        variant: "feedback",
        resolved: badge.allResolved,
        unseen: unseenThreads.has(badge.threadId),
        active: isActive,
        unplaced: badge.unplaced,
        placement: "fixed",
        tail,
        pinId: badge.threadId,
        controls: popoverId,
        style: { top, left },
        // Who started it, in initials and colour, as their avatar does on a comment. Without a name,
        // the feedback icon in grey.
        author: badge.author,
        monogram: badge.author && badge.author !== ANONYMOUS ? initials(badge.author) : undefined,
        label:
          (badge.allResolved
            ? fill(labels.feedbackAllResolved, { count: badge.totalCount })
            : fill(labels.feedbackOpen, { count: badge.openCount })) +
          (badge.author ? `, ${badge.author}` : "") +
          (unseenThreads.has(badge.threadId) ? `, ${labels.markerUnseen}` : ""),
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          setActiveAnnotationId(isActive ? null : badge.threadId);
        },
      })
    );
  }

  for (const stack of stacks) {
    const { items } = stack;
    const isActive = stack === shownStack;
    const { left, top, tail } = stackPin(stack);
    const [front, ...rest] = items;
    // Open, it keeps the id it opened with, so it goes back into the pin it came from.
    const pinId = isActive ? shownRef.current!.pinId : front.id;
    const unseen =
      !!commentsConfig &&
      items.some((i) => (i.kind === "annotation" ? unseenAnnotationIds : unseenThreads).has(i.id));
    const names = items.map((i) => (i.kind === "annotation" ? i.annotation.title : i.comment.auteur)).join(", ");
    const author = front.kind === "feedback" ? front.comment.auteur : undefined;

    elements.push(
      React.createElement(MarkerBadge, {
        key: `stack-${pinId}`,
        variant: front.kind,
        type: front.kind === "annotation" ? front.annotation.type : undefined,
        author,
        monogram: author && author !== ANONYMOUS ? initials(author) : undefined,
        behind: rest
          .slice(0, STACK_BEHIND)
          .map((i) => (i.kind === "annotation" ? { type: i.annotation.type ?? "documentation" } : { author: i.comment.auteur })),
        resolved: items.every((i) => i.kind === "feedback" && i.resolved),
        unseen,
        active: isActive,
        placement: "fixed",
        tail,
        pinId,
        controls: stackId,
        style: { top, left },
        label:
          fill(labels.stackMarker, { count: items.length, names }) + (unseen ? `, ${labels.markerUnseen}` : ""),
        onClick: (e: React.MouseEvent) => {
          e.stopPropagation();
          if (isActive) closeStack();
          else showStack(items.map((i) => i.id));
        },
      })
    );
  }

  if (shownStack) {
    const { left, top } = stackPin(shownStack);
    const { pinId } = shownRef.current!;
    elements.push(
      React.createElement(PinStackPopover, {
        key: `stack-popover-${pinId}`,
        id: stackId,
        items: shownStack.items,
        activeId: activeAnnotationId,
        pinId,
        onSelect: setActiveAnnotationId,
        onBack: () => showStack(shownRef.current?.ids ?? []),
        onClose: closeStack,
        style: getPinPopoverStyle(new DOMRect(left, top, BADGE_SIZE, BADGE_SIZE), 320, POPOVER_MAX_HEIGHT),
      })
    );
  }

  if (activeBadge && (about || !withReplies)) {
    elements.push(
      React.createElement(AnnotationPopover, {
        key: `feedback-popover-${activeBadge.threadId}`,
        id: popoverId,
        about,
        header: React.createElement(
          PlaceTrail,
          isComponentWide(activeBadge)
            ? { className: "orbit-mono", component: activeBadge.component }
            : { className: "orbit-mono", component: activeBadge.component, element: activeBadge.label }
        ),
        extra:
          activeBadge.component && isComponentWide(activeBadge)
            ? React.createElement(InstanceComments, {
                component: activeBadge.component,
                onOpen: (c: Comment) => {
                  if (!c.annotationId) return;
                  const elsewhere = c.pagina && !isOnPage(c, currentRoute, componentsOnPage);
                  openThreadOnPage(threadIdOf(c), elsewhere ? c.pagina : undefined);
                },
              })
            : undefined,
        showComments: true,
        comments,
        isLoading,
        error,
        onSubmit: submitComment,
        onClose: close,
        pinId: activeBadge.threadId,
        // On its pin, covering it.
        style: (() => {
          const { left, top } = pinFor(activeBadge);
          return getPinPopoverStyle(
            new DOMRect(left, top, BADGE_SIZE, BADGE_SIZE),
            320,
            POPOVER_MAX_HEIGHT
          );
        })(),
      })
    );
  }

  return React.createElement(React.Fragment, null, ...elements);
}
