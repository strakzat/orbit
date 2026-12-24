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
  POPOVER_MAX_HEIGHT,
  besidePin,
  stackedPin,
  pinOnCorner,
  unplacedBadgeRect,
  type PinTail,
} from "./marker-geometry";
import { markerElement, outOfArea, sameRect, unplacedAnnotationIds } from "./marker-placement";
import type { Comment } from "../types";

interface FeedbackBadgeInfo {
  /** By `threadIdOf`: one comment, or with replies off everything on the element. */
  threadId: string;
  /** Its place among the threads on its element, from 0: each has a pin. */
  index: number;
  annotationId: string;
  label: string;
  rect: DOMRect;
  openCount: number;
  totalCount: number;
  allResolved: boolean;
  /** An annotation badge already sits in this element's corner. */
  sharesCorner: boolean;
  /** The element is gone; parked in the unplaced column instead. */
  unplaced: boolean;
  /** Feedback on a component: its name. */
  component?: string;
  /** Who started the thread: the first comment's author. */
  author: string;
}

const sameBadge = (a: FeedbackBadgeInfo, b: FeedbackBadgeInfo) =>
  a.threadId === b.threadId &&
  a.index === b.index &&
  a.annotationId === b.annotationId &&
  a.label === b.label &&
  a.openCount === b.openCount &&
  a.totalCount === b.totalCount &&
  a.allResolved === b.allResolved &&
  a.sharesCorner === b.sharesCorner &&
  a.unplaced === b.unplaced &&
  a.component === b.component &&
  a.author === b.author &&
  sameRect(a.rect, b.rect);

/** Its own pin on the element's corner, or a plain badge beside the annotation's pin there,
    or parked without a tail. */
function pinFor(badge: FeedbackBadgeInfo): { left: number; top: number; tail?: PinTail } {
  if (badge.unplaced) return { left: badge.rect.left, top: badge.rect.top };
  const pin = pinOnCorner(badge.rect);
  // Beside an annotation's pin the first has no tail, but the row still runs the way that pin's goes.
  const { tail, ...at } = stackedPin(
    badge.sharesCorner ? { ...besidePin(pin), tail: pin.tail } : pin,
    badge.index,
    pickArea()
  );
  return badge.sharesCorner ? at : { ...at, tail };
}

/**
 * Renders floating feedback badges on DOM elements that have comments
 * but are NOT wrapped in an AnnotationMarker component.
 * AnnotationMarker already renders its own feedback badges.
 */
export function FeedbackMarkers() {
  useAnnotationStyles();

  const {
    annotationMode,
    inspectorActive,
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
  } = useAnnotationsSafe();

  const [badges, setBadges] = useState<FeedbackBadgeInfo[]>([]);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const popoverId = useStableId("orbit-feedback-popover");

  // Not while picking: the spotlight is about the one element feedback goes on.
  const showMarkers = mounted && annotationMode && !inspectorActive;

  const activeBadge = activeAnnotationId
    ? badges.find((b) => b.threadId === activeAnnotationId)
    : undefined;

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
    if (about) aboutRef.current = activeAnnotationId;
    else if (activeAnnotationId && aboutRef.current === activeAnnotationId) {
      aboutRef.current = null;
      setActiveAnnotationId(null);
      // Unless the viewer is somewhere else: someone else can have deleted it.
      if (!document.activeElement || document.activeElement === document.body) {
        document.querySelector<HTMLElement>('[data-annotation-button="feedback"]')?.focus();
      }
    }
  }, [about, activeAnnotationId, setActiveAnnotationId]);

  const updateBadges = useCallback(() => {
    if (!commentsConfig || !showMarkers) {
      setBadges([]);
      return;
    }

    // An annotation's own thread is on its pin, wrapped (AnnotationMarker) or found
    // (AutoAnnotationMarkers): a dot there says what is unread, not a second badge here.
    const pinned = new Set(registeredMarkerIds);
    for (const a of allAnnotations) {
      if (a.target === "global" || matchRoute(a.target, currentRoute)) pinned.add(a.id);
    }

    // A pin per thread, filtering to current page only
    const grouped = new Map<string, Comment[]>();
    for (const c of allComments) {
      if (!c.annotationId || pinned.has(c.annotationId)) continue;
      // Failed: no pin, unless its thread is open. It doesn't vanish from under the viewer.
      const threadId = threadIdOf(c);
      if (!hasPin(c) && threadId !== activeAnnotationId) continue;
      // Feedback on a component goes wherever the component is; the rest stays on its page.
      if (!isComponentWide(c) && !c.pagina && threadId !== activeAnnotationId) continue;
      if (!isOnPage(c, currentRoute, componentsOnPage)) continue;
      const list = grouped.get(threadId) || [];
      list.push(c);
      grouped.set(threadId, list);
    }

    // The elements the annotation badges will occupy. A comment and an annotation
    // can point at the same element through different ids — the comment through the
    // element's own id, the annotation through its marker id — and then neither
    // component knows about the other and both draw in the same corner.
    const area = pickArea();
    const annotated = new Set<Element>();
    for (const annotation of allAnnotations) {
      const el = markerElement(annotation.elementId || annotation.id);
      if (el) annotated.add(el);
    }

    // The unplaced column starts below whatever AutoAnnotationMarkers parked there.
    let slot = unplacedAnnotationIds(allAnnotations, registeredMarkerIds, currentRoute)
      .length;

    const newBadges: FeedbackBadgeInfo[] = [];
    const onElement = new Map<Element, number>();
    // Oldest first: a new comment joins the end of the row, and the pins before it stay put.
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
      if (openCount === 0 && !showResolvedPins && !news && threadId !== activeAnnotationId) continue;
      // An open thread stays: it follows its pin to the edge of the frame.
      if (el && threadId !== activeAnnotationId && outOfArea(el.getBoundingClientRect(), area)) continue;
      // The thread's first comment, whatever order the API gave them in.
      const first = comments
        .reduce<Comment | null>((a, b) => (a && a.aangemaakt <= b.aangemaakt ? a : b), null);

      const index = el ? onElement.get(el) ?? 0 : 0;
      if (el) onElement.set(el, index + 1);

      newBadges.push({
        threadId,
        index,
        annotationId,
        label: comments[0]?.label ?? annotationId,
        // Feedback on an element that no longer exists still has to be reachable,
        // so it is parked rather than dropped.
        rect: el ? el.getBoundingClientRect() : unplacedBadgeRect(slot++),
        openCount,
        totalCount: comments.length,
        allResolved: openCount === 0,
        sharesCorner: !!el && (annotated.has(el) || !!el.closest(".orbit-marker-wrap")),
        unplaced: !el,
        component,
        author: first?.auteur ?? "",
      });
    }

    // Unchanged is no render: the observer below would otherwise run on every commit.
    setBadges((prev) =>
      prev.length === newBadges.length && prev.every((b, i) => sameBadge(b, newBadges[i])) ? prev : newBadges
    );
  }, [
    allComments,
    allReplies,
    unseenReplyIds,
    allAnnotations,
    registeredMarkerIds,
    commentsConfig,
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

  if (!showMarkers || badges.length === 0) return null;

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
