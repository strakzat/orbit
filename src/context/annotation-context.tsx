import React, { createContext, useState, useCallback, useEffect, useMemo, useRef, useReducer } from "react";
import type {
  SendFailure,
  PanelView,
  AnnotationContextValue,
  AnnotationProviderProps,
  Comment,
  OrbitLanguage,
  OrbitVariant,
  TourStepId,
} from "../types";
import { ANONYMOUS, COMPONENT_ATTR, resolveSettings } from "../constants";
import { resolveLabels } from "../labels";
import { useViewer } from "../hooks/use-viewer";
import { useSeen } from "../hooks/use-seen";
import { failureFrom } from "../utils/send-failure";
import { useOwnComments } from "../hooks/use-own-comments";
import { useAnnotationStyles } from "../styles/inject";
import { applyRuntimeTokens } from "../styles/brand";
import { matchRoute, navigateTo } from "../utils/route-matching";
import { afterCapture, isCapturing } from "../utils/screenshot";
import { readOverviewLink } from "../utils/overview";
import { Inspector, INSPECTOR_TOGGLE_ATTR } from "../components/inspector";
import { FeedbackToasts } from "../components/feedback-toasts";
import { FeedbackMarkers } from "../components/feedback-markers";
import { AutoAnnotationMarkers } from "../components/auto-annotation-markers";
import { useAllComments } from "../hooks/use-all-comments";
import { applyVariant, describeVariants as describe, holdsValue, threadVariants } from "../utils/variants";
import { visibleComments } from "../utils/threads";
import { SEND_TIMEOUT_MS } from "../utils/post-comment";
import { withOwnEmoji } from "../utils/emoji";
import { useEmojiKey } from "../hooks/use-emoji-key";
import { stageMs } from "../utils/stage";
import { tourAnchors, tourSample, type TourAnchor } from "../utils/tour";

/** The names of the components on the page now. */
function readComponents(): Set<string> {
  const names = new Set<string>();
  document.querySelectorAll(`[${COMPONENT_ATTR}]`).forEach((el) => {
    const name = el.getAttribute(COMPONENT_ATTR)?.trim();
    if (name) names.add(name);
  });
  return names;
}

// During the tour no wrapper shows a pin, so none of them stands in for feedback's own pin.
const NO_MARKERS: Set<string> = new Set();
// How long the next variant waits for the last one to show.
const VARIANT_WAIT_MS = 1000;
const NOTHING_TO_MARK = () => {};
const NO_REPLIES: Set<string> = new Set();

const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && Array.from(a).every((name) => b.has(name));

export const AnnotationContext = createContext<AnnotationContextValue | null>(null);

/** Whether a key press is text going into a field (of the project's or Orbit's own). */
function isTyping(target: EventTarget | null): boolean {
  const el = target instanceof HTMLElement ? target : null;
  if (!el) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file"].includes(el.type);
  }
  return false;
}

// Long enough for the next polls to have it: a list read just before the write would drop the pin.
const SENT_LINGER_MS = 60_000;

export function AnnotationProvider({
  annotations,
  currentRoute = "/",
  settings: settingsOverride,
  labels: labelsOverride,
  language: projectLanguage = "nl",
  comments: commentsConfig,
  children,
}: AnnotationProviderProps) {
  useAnnotationStyles();

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const settings = useMemo(() => resolveSettings(settingsOverride), [settingsOverride]);
  // The viewer's language when they chose one, else the project's.
  const {
    viewer,
    setViewerName,
    setViewerLanguage,
    setViewerShowMarkers,
    setViewerShowResolved,
    setViewerTourSeen,
  } = useViewer();
  const showResolvedPins = viewer.showResolved ?? false;
  const language: OrbitLanguage = viewer.language ?? projectLanguage;
  const labels = useMemo(() => resolveLabels(language, labelsOverride), [language, labelsOverride]);


  // The settings-driven half of the token layer: one brand colour, plus the label
  // colour that keeps enough contrast on top of it, plus the stacking base.
  useEffect(
    () => applyRuntimeTokens(settings.accentColor, settings.zIndex),
    [settings.accentColor, settings.zIndex]
  );

  // The pins on the page, annotations and feedback: the viewer's choice, else the project's. Apart
  // from the panel, which opens and closes without them.
  const annotationMode = viewer.showMarkers ?? settings.defaultVisible;
  const [panelOpen, setPanelOpenState] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pickedView, setPickedView] = useState<PanelView | null>(null);
  const [openThreadId, setOpenThreadId] = useState<string | null>(null);
  // The stack of pins behind it, for the way back to its list. Another thread is not from that list.
  const [openStack, setOpenStack] = useState<readonly string[] | null>(null);
  const setActiveAnnotationId = useCallback((id: string | null) => {
    setOpenThreadId(id);
    setOpenStack((stack) => (id !== null && stack?.includes(id) ? stack : null));
  }, []);
  const showStack = useCallback((ids: readonly string[]) => {
    setOpenThreadId(null);
    setOpenStack(ids);
  }, []);
  const [stackedIds, setStackedState] = useState<ReadonlySet<string>>(() => new Set());
  const setStackedIds = useCallback((ids: readonly string[]) => {
    setStackedState((prev) => (prev.size === ids.length && ids.every((id) => prev.has(id)) ? prev : new Set(ids)));
  }, []);

  const setAnnotationMode = useCallback(
    (show: boolean) => {
      setViewerShowMarkers(show);
      // Hidden is nothing on the page, an open popover included.
      if (!show) setActiveAnnotationId(null);
    },
    [setViewerShowMarkers]
  );
  const annotationModeRef = useRef(annotationMode);
  annotationModeRef.current = annotationMode;
  const [hoveredAnnotationId, setHoveredAnnotationId] = useState<string | null>(null);
  const [inspectorActive, setInspectorActiveState] = useState(false);
  const inspectorActiveRef = useRef(inspectorActive);
  inspectorActiveRef.current = inspectorActive;

  // Reading the list or placing feedback, never both: turning one on turns the other off. Here
  // rather than on the rail, so the shortcut and the tour follow it too. Off leaves the other be.
  // Placing feedback only interrupts it: what was open comes back after. Anything else that opens or
  // closes the panel has decided for itself.
  const panelOpenRef = useRef(panelOpen);
  panelOpenRef.current = panelOpen;
  const panelReturnsRef = useRef(false);
  const panelViewRef = useRef<PanelView | undefined>(undefined);
  const setPanelOpen = useCallback((open: boolean, view?: PanelView) => {
    panelReturnsRef.current = false;
    setPanelOpenState(open);
    if (!open) return;
    setPickedView(view ?? null);
    setInspectorActiveState(false);
    // One place to read: the thread on a pin closes. A pin clicked after this opens over the page again.
    setActiveAnnotationId(null);
  }, []);
  const setInspectorActive = useCallback((active: boolean) => {
    setInspectorActiveState(active);
    if (!active) {
      if (panelReturnsRef.current) setPanelOpen(true, panelViewRef.current);
      return;
    }
    if (!inspectorActiveRef.current) panelReturnsRef.current = panelOpenRef.current;
    setPanelOpenState(false);
    setOpenStack(null);
  }, [setPanelOpen]);
  useState(readOverviewLink);
  // Only while there is an overview to show it: a route without the shell keeps its pins.
  const [overviewMounted, setOverviewMounted] = useState(false);
  const setPanelExpanded = useCallback((enlarge: boolean) => {
    setExpanded(enlarge);
    // Behind it a thread on a pin would stay open, and read.
    if (enlarge) setActiveAnnotationId(null);
  }, []);
  const [contextStack, setContextStack] = useState<string[]>([]);

  // The tour. While it runs, the context holds its samples instead of the project's data.
  const [tourStep, setTourStep] = useState<TourStepId | null>(null);
  const [tourComments, setTourComments] = useState<Comment[]>([]);
  const [tourPractised, setTourPractised] = useState(0);
  const tourStepRef = useRef(tourStep);
  tourStepRef.current = tourStep;
  const [anchors, setAnchors] = useState<TourAnchor[] | null>(null);
  const touring = tourStep !== null;
  const touringRef = useRef(touring);
  touringRef.current = touring;
  // Closing the panel leaves it enlarged for the next time; the tour shows the small one.
  const panelExpanded = panelOpen && expanded && overviewMounted && !touring;
  // Closed, the page still has to come back to its place: until then nothing on it can be measured.
  const [wasExpanded, setWasExpanded] = useState(false);
  const [isReturning, setIsReturning] = useState(false);
  if (wasExpanded !== panelExpanded) {
    setWasExpanded(panelExpanded);
    setIsReturning(wasExpanded);
  }
  useEffect(() => {
    if (!isReturning) return;
    const timer = window.setTimeout(() => setIsReturning(false), stageMs());
    return () => window.clearTimeout(timer);
  }, [isReturning]);
  const pageCovered = panelExpanded || isReturning;

  const leaveEverything = useCallback(() => {
    setPanelOpen(false);
    setInspectorActive(false);
    setActiveAnnotationId(null);
  }, [setPanelOpen, setInspectorActive]);

  const startTour = useCallback(() => {
    leaveEverything();
    setTourStep("welcome");
  }, [leaveEverything]);

  const strikeStage = useCallback(() => {
    leaveEverything();
    setTourStep(null);
    setAnchors(null);
  }, [leaveEverything]);

  const endTour = useCallback(() => {
    strikeStage();
    setViewerTourSeen();
  }, [strikeStage, setViewerTourSeen]);

  // Cut off, not finished: only the shell can run a tour, so without it the stage is struck. Not
  // seen, like a reload halfway. Nothing to do without a tour: the shell also goes on any other day.
  const abandonTour = useCallback(() => {
    if (touringRef.current) strikeStage();
  }, [strikeStage]);

  const addTourComment = useCallback<AnnotationContextValue["addTourComment"]>((comment) => {
    // Practice: it's kept nowhere, not even for the rest of the tour. It only says it happened.
    // From the picker: with the picker closed the pins are back, and a reply there is a reply.
    if (tourStepRef.current === "feedback" && inspectorActiveRef.current) {
      setTourPractised((count) => count + 1);
      return;
    }
    setTourComments((prev) => [
      ...prev,
      {
        ...comment,
        id: `orbit-tour-own-${prev.length}`,
        status: "Open",
        antwoord: null,
        aangemaakt: new Date().toISOString(),
        pagina: routeRef.current,
      },
    ]);
  }, []);

  // A reply in a sample thread stays for as long as that thread is on the page, and no longer.
  useEffect(() => {
    if (tourStep !== "pins") setTourComments([]);
  }, [tourStep]);

  // Where the samples sit, read once the welcome card is done: by then the page has rendered.
  useEffect(() => {
    if (touring && tourStep !== "welcome") setAnchors((prev) => prev ?? tourAnchors());
  }, [touring, tourStep]);

  const contextStackRef = useRef(contextStack);
  contextStackRef.current = contextStack;

  const pushContext = useCallback((context: string) => {
    setContextStack((prev) => [...prev, context]);
  }, []);

  const popContext = useCallback(() => {
    setContextStack((prev) => prev.slice(0, -1));
  }, []);

  // Warn when currentRoute is not provided but annotations have route targets
  useEffect(() => {
    if (
      currentRoute === "/" &&
      annotations.some((a) => a.target !== "global" && a.target !== "/")
    ) {
      console.warn(
        '[@strakzat/orbit] currentRoute prop is not set on AnnotationProvider, ' +
        'but some annotations have route-specific targets. The "current page" filter will not work correctly. ' +
        'Pass currentRoute={window.location.pathname} or your router\'s current path.'
      );
    }
  }, []);

  // Clear context stack on route change
  const prevRouteRef = useRef(currentRoute);
  // A pin belongs to its page: its thread closes with it, unless it is why the route changed.
  const threadForRouteRef = useRef<string | null>(null);
  // The route a pin's pending variants are for. The shell registers before this effect runs, so
  // applying checks it too: a project's variants on the next page must not catch them.
  const pendingPinRouteRef = useRef<string | null>(null);
  useEffect(() => {
    if (prevRouteRef.current !== currentRoute) {
      setContextStack([]);
      prevRouteRef.current = currentRoute;
      if (threadForRouteRef.current === null) setActiveAnnotationId(null);
      else if (pendingPinRouteRef.current !== null) pendingPinRouteRef.current = currentRoute;
      threadForRouteRef.current = null;
    }
  }, [currentRoute]);

  const openThreadOnPage = useCallback((id: string, pagina?: string) => {
    if (pagina) {
      threadForRouteRef.current = id;
      navigateTo(pagina);
    }
    // Reading a thread is not placing feedback either, and it is on the page, not in the panel.
    panelReturnsRef.current = false;
    setInspectorActive(false);
    setActiveAnnotationId(id);
  }, [setInspectorActive]);

  // Keyboard shortcut: Cmd+. / Ctrl+. shows or hides the pins, as the profile's switch does.
  useEffect(() => {
    if (!settings.keyboardShortcut) return;

    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        if (touringRef.current) return;
        setAnnotationMode(!annotationModeRef.current);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [settings.keyboardShortcut, setAnnotationMode]);

  // C: place feedback, like the rail's button; C again stops. A bare letter, so it stands down
  // whenever the key means something else: typing in a field, a modifier held, a held-down
  // repeat, an IME composing, or a page that already handled the key itself.
  const commentsOn = !!commentsConfig?.enabled;
  useEffect(() => {
    if (!settings.keyboardShortcut || !commentsOn) return;

    const handler = (e: KeyboardEvent) => {
      if (e.key !== "c" && e.key !== "C") return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat || e.isComposing) return;
      if (e.defaultPrevented || isTyping(e.target) || touringRef.current) return;
      e.preventDefault();
      // The panel closes with the focus in it: to the button that ends the mode, not to the top of
      // the page.
      const toggle = () => document.querySelector<HTMLElement>(`[${INSPECTOR_TOGGLE_ATTR}]`);
      const isLosingFocus = !!document.activeElement?.closest(
        ".orbit-panel, .orbit-overview, .orbit-rail--top, .orbit-rail--top ~ .orbit-profile"
      );
      if (isLosingFocus) toggle()?.focus();
      // The top bar doesn't have the button: it comes with the bar at the foot.
      if (isLosingFocus && !toggle()) requestAnimationFrame(() => toggle()?.focus({ preventScroll: true }));
      setInspectorActive(!inspectorActiveRef.current);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [settings.keyboardShortcut, commentsOn, setInspectorActive]);

  // Shift + R: resolved feedback's pins on or off, as the profile's switch does. Figma has no key
  // for its "Show resolved comments"; R for resolved, with Shift so a bare R stays the page's.
  // The same stand-downs as C.
  const showResolvedRef = useRef(showResolvedPins);
  showResolvedRef.current = showResolvedPins;
  useEffect(() => {
    if (!settings.keyboardShortcut || !commentsOn) return;

    const handler = (e: KeyboardEvent) => {
      if (e.key !== "R" && e.key !== "r") return;
      if (!e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.isComposing) return;
      if (e.defaultPrevented || isTyping(e.target) || touringRef.current) return;
      e.preventDefault();
      setViewerShowResolved(!showResolvedRef.current);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [settings.keyboardShortcut, commentsOn, setViewerShowResolved]);

  // Track which annotation IDs are rendered by AnnotationMarker wrappers
  const [registeredMarkerIds, setRegisteredMarkerIds] = useState<Set<string>>(() => new Set());
  // Force re-render counter so consumers see registration changes
  const [, forceUpdate] = useReducer((x: number) => x + 1, 0);

  const registerMarkerId = useCallback((id: string) => {
    setRegisteredMarkerIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    forceUpdate();
  }, []);

  const unregisterMarkerId = useCallback((id: string) => {
    setRegisteredMarkerIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    forceUpdate();
  }, []);

  // The components on the page, for their feedback: it shows wherever they are. Read from the DOM
  // after it changed rather than during a render, which still sees the page before it.
  const [componentsOnPage, setComponentsOnPage] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!commentsOn) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = readComponents();
      setComponentsOnPage((prev) => (sameSet(prev, next) ? prev : next));
    };
    update();
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(update);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [COMPONENT_ATTR],
    });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [commentsOn]);

  // The shell's variants, kept for the moment feedback is sent rather than in state: a variant
  // changing re-renders the shell, not every consumer of this context.
  const variantsRef = useRef<OrbitVariant[]>([]);
  const routeRef = useRef(currentRoute);
  routeRef.current = currentRoute;
  const labelsRef = useRef(labels);
  labelsRef.current = labels;
  // What opening a thread still has to apply. A project may register a variant only on its page or
  // tab, so it can come after a navigation or after another variant: applied when it's there, once,
  // and the viewer can then change it with the thread still open. One at a time, each after the last
  // one shows in the variants: an `onChange` closes over the render it came from, and a re-render
  // alone isn't that render, so two in a row could undo each other's URL.
  const pendingVariantsRef = useRef(new Map<string, string>());
  const waitingVariantRef = useRef<{ id: string; raw: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const [threadVariantsApplied, noteVariantApplied] = useReducer((x: number) => x + 1, 0);
  const clearPendingVariants = useCallback(() => {
    pendingVariantsRef.current.clear();
    if (waitingVariantRef.current) clearTimeout(waitingVariantRef.current.timer);
    waitingVariantRef.current = null;
  }, []);
  const applyPendingVariants = useCallback(function applyNext(): void {
    // Feedback was just placed, and the thread behind it is open again: first its screenshot.
    if (isCapturing()) return afterCapture(applyNext);
    const pinRoute = pendingPinRouteRef.current;
    if (pinRoute !== null && pinRoute !== routeRef.current && threadForRouteRef.current === null) {
      clearPendingVariants();
      return;
    }
    const variants = variantsRef.current;
    const waiting = waitingVariantRef.current;
    if (waiting) {
      const variant = variants.find((v) => v.id === waiting.id);
      if (!variant || !holdsValue(variant, waiting.raw)) return;
      clearTimeout(waiting.timer);
      waitingVariantRef.current = null;
    }
    const pending = pendingVariantsRef.current;
    for (const variant of variants) {
      const raw = pending.get(variant.id);
      if (raw === undefined) continue;
      pending.delete(variant.id);
      if (applyVariant(variant, raw)) {
        noteVariantApplied();
        // A project may refuse the value: the rest doesn't wait for it forever.
        const timer = setTimeout(() => {
          waitingVariantRef.current = null;
          applyNext();
        }, VARIANT_WAIT_MS);
        waitingVariantRef.current = { id: variant.id, raw, timer };
        return;
      }
    }
  }, [clearPendingVariants]);
  useEffect(() => clearPendingVariants, [clearPendingVariants]);
  const registerVariants = useCallback(
    (variants: OrbitVariant[] | undefined) => {
      variantsRef.current = variants ?? [];
      applyPendingVariants();
    },
    [applyPendingVariants]
  );
  const describeVariants = useCallback(
    () => describe(variantsRef.current, routeRef.current, labelsRef.current),
    []
  );

  // One poller for the whole module: the rail shows the open count at all times, and the panel,
  // the markers and the rail all read this one list rather than each fetching their own.
  const {
    comments: fetchedComments,
    isLoading: commentsLoading,
    error: commentsError,
    refresh: refreshComments,
  } = useAllComments({
    apiBase: commentsConfig?.apiBase ?? "",
    project: commentsConfig?.project ?? "",
    enabled: !!commentsConfig?.enabled,
  });

  // The viewer's own comments, which they can delete. A deleted one leaves every list at once,
  // before the API's next list confirms it.
  const { tokens: ownTokens, remember: rememberOwnComment, forget: forgetOwnComment } = useOwnComments(
    commentsConfig?.project ?? ""
  );
  const [deletedCommentIds, setDeletedCommentIds] = useState<Set<string>>(() => new Set());

  // Comments on their way: on the page before the API has them, so placing one doesn't wait for
  // the screenshot and the upload. Once sent, one stays until the API's list has it; a failed one
  // stays until it is sent again or discarded, or its text would be gone.
  const [outbox, setOutbox] = useState<Comment[]>([]);
  const deliveries = useRef(new Map<string, () => Promise<{ id: string } | null>>());
  const outboxCount = useRef(0);
  const sentAs = useRef(new Map<string, string>());

  const deliverComment = useCallback(
    async (id: string) => {
      const deliver = deliveries.current.get(id);
      if (!deliver) return;
      const mark = (delivery: Comment["delivery"], newId = id, deliveryFailure?: SendFailure) =>
        setOutbox((prev) =>
          prev.map((c) => (c.id === id ? { ...c, id: newId, delivery, deliveryFailure, deliveryToastGone: false } : c))
        );
      mark("sending");
      try {
        const created = await deliver();
        const sentId = created?.id ?? id;
        // Its thread may be open already, or hold a draft: it goes on under the id it began with.
        sentAs.current.set(sentId, id);
        deliveries.current.delete(id);
        mark("sent", sentId);
        await refreshComments();
        window.setTimeout(() => setOutbox((prev) => prev.filter((c) => c.id !== sentId)), SENT_LINGER_MS);
      } catch (err) {
        console.warn("[@strakzat/orbit] Feedback niet verstuurd:", err);
        mark("failed", id, failureFrom(err, navigator.onLine));
      }
    },
    [refreshComments]
  );

  const sendFeedback = useCallback<AnnotationContextValue["sendFeedback"]>(
    (comment, deliver) => {
      outboxCount.current += 1;
      const id = `orbit-outbox-${outboxCount.current}`;
      deliveries.current.set(id, deliver);
      setOutbox((prev) => [
        ...prev,
        {
          ...comment,
          id,
          status: "Open",
          antwoord: null,
          aangemaakt: new Date().toISOString(),
          // A reply is on the page of what it answers, wherever it was written.
          pagina: comment.pagina ?? routeRef.current,
          delivery: "sending",
        },
      ]);
      void deliverComment(id);
    },
    [deliverComment]
  );

  // Only a comment that is still failed: a retry dismisses the toast too, and keeps its pin.
  const settleFailedComment = useCallback((id: string) => {
    setOutbox((prev) =>
      prev.map((c) => (c.id === id && c.delivery === "failed" ? { ...c, deliveryToastGone: true } : c))
    );
  }, []);

  const discardComment = useCallback((id: string) => {
    deliveries.current.delete(id);
    setOutbox((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // What isn't with the API yet is only here: leaving the page asks first.
  const unsent = outbox.some((c) => c.delivery !== "sent");
  useEffect(() => {
    if (!unsent) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [unsent]);

  const withReplies = !!commentsConfig?.replies;
  // Comments and replies in one list, as the API gives them. Only the tour and this provider read
  // it: everything else gets the two apart, so nothing counts a reply as feedback.
  const threadedComments = useMemo(() => {
    const fetched = new Set(fetchedComments.map((c) => c.id));
    const comments = [...fetchedComments, ...outbox.filter((c) => !fetched.has(c.id))];
    return visibleComments(comments, deletedCommentIds);
  }, [fetchedComments, outbox, deletedCommentIds]);
  const realComments = useMemo(
    () => (withReplies ? threadedComments : threadedComments.filter((c) => !c.parentId)),
    [withReplies, threadedComments]
  );
  const firstIdOf = useCallback((id: string) => sentAs.current.get(id) ?? id, []);
  const threadIdOf = useCallback(
    (c: Comment) => (withReplies ? firstIdOf(c.parentId ?? c.id) : c.annotationId ?? c.id),
    [withReplies]
  );
  const inThread = useCallback(
    (c: Comment, threadId: string) => c.annotationId === threadId || threadIdOf(c) === threadId,
    [threadIdOf]
  );
  // A comment on an element with an annotation's pin is read in that annotation's thread, so its own id
  // opens it too. Decided here and not by who opens it: on another page the pin isn't there yet.
  const activeAnnotationId = useMemo(() => {
    if (!withReplies || openThreadId === null) return openThreadId;
    const id = realComments.find((c) => threadIdOf(c) === openThreadId)?.annotationId;
    const hasPin =
      id !== undefined &&
      (registeredMarkerIds.has(id) ||
        annotations.some((a) => a.id === id && (a.target === "global" || matchRoute(a.target, currentRoute))));
    return hasPin ? id : openThreadId;
  }, [withReplies, openThreadId, realComments, threadIdOf, registeredMarkerIds, annotations, currentRoute]);
  const [announcement, setAnnouncement] = useState("");
  const announceTimer = useRef<ReturnType<typeof setTimeout>>();
  // Emptied first: the same words twice are no change, and a screen reader says nothing.
  const announce = useCallback((text: string) => {
    setAnnouncement("");
    clearTimeout(announceTimer.current);
    announceTimer.current = setTimeout(() => setAnnouncement(text), 50);
  }, []);
  useEffect(() => () => clearTimeout(announceTimer.current), []);
  const isOwnComment = useCallback((id: string) => id in ownTokens, [ownTokens]);
  const apiBase = commentsConfig?.apiBase;
  const project = commentsConfig?.project ?? "";
  const deleteComment = useCallback(
    async (id: string, onAccepted?: () => void) => {
      const token = ownTokens[id];
      if (!token) throw new Error("Not a comment of this viewer's");
      // The dialog waits for the answer over an inert page, so there has to be one.
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
      const res = await fetch(`${apiBase || window.location.origin}/api/comments`, {
        method: "DELETE",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project, id, token }),
      }).finally(() => clearTimeout(timeout));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      onAccepted?.();
      setDeletedCommentIds((prev) => new Set(prev).add(id));
      // A reply still on its way, or failed, has nothing to hang on any more.
      setOutbox((prev) => prev.filter((c) => c.parentId !== id));
      forgetOwnComment(id);
      void refreshComments();
    },
    [ownTokens, apiBase, project, forgetOwnComment, refreshComments]
  );

  // The viewer's own emoji, laid over whatever list a comment came from: each polls on its own, and
  // a click has to stay through the poll that left before it.
  const { emojiId, getKey: getEmojiKey, rememberId: rememberEmojiId } = useEmojiKey(project);
  const [emojiEdits, setEmojiEdits] = useState<ReadonlyMap<string, ReadonlyMap<string, boolean>>>(() => new Map());
  // The tour's stay in the tour.
  useEffect(() => setEmojiEdits(new Map()), [touring]);
  const editEmoji = useCallback(
    (commentId: string, emoji: string, on: boolean | undefined) =>
      setEmojiEdits((prev) => {
        const edits = new Map(prev.get(commentId));
        if (on === undefined) edits.delete(emoji);
        else edits.set(emoji, on);
        return new Map(prev).set(commentId, edits);
      }),
    []
  );
  // One at a time: the server reads the row and writes it back, and two at once lose one.
  const emojiQueue = useRef<Promise<unknown>>(Promise.resolve());
  const emojiTurns = useRef(new Map<string, number>());
  // What the API last said yes to: a list on the page may be older than that.
  const emojiSaved = useRef(new Map<string, boolean>());
  const viewerName = viewer.name.trim() || ANONYMOUS;
  const setEmoji = useCallback(
    async (commentId: string, emoji: string, on: boolean) => {
      editEmoji(commentId, emoji, on);
      if (touringRef.current) return;
      const slot = `${commentId} ${emoji}`;
      const turn = (emojiTurns.current.get(slot) ?? 0) + 1;
      emojiTurns.current.set(slot, turn);
      // A later click on the same emoji decides, not what became of this one.
      const isLast = () => emojiTurns.current.get(slot) === turn;
      const letGoLater = () =>
        window.setTimeout(() => {
          if (!isLast()) return;
          emojiSaved.current.delete(slot);
          editEmoji(commentId, emoji, undefined);
        }, SENT_LINGER_MS);
      const send = async () => {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
        const res = await fetch(`${apiBase || window.location.origin}/api/comments`, {
          method: "PATCH",
          // Through a click on a link right after it.
          keepalive: true,
          signal: controller.signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ project, id: commentId, emoji, on, name: viewerName, key: getEmojiKey() }),
        }).finally(() => clearTimeout(timeout));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const { viewerId } = await res.json();
        if (typeof viewerId === "string") rememberEmojiId(viewerId);
      };
      const sending = emojiQueue.current.then(send);
      emojiQueue.current = sending.catch(() => {});
      try {
        await sending;
        emojiSaved.current.set(slot, on);
        void refreshComments();
        letGoLater();
      } catch (err) {
        console.warn("[@strakzat/orbit] Emoji niet opgeslagen:", err);
        if (!isLast()) return;
        editEmoji(commentId, emoji, emojiSaved.current.get(slot));
        letGoLater();
        throw err;
      }
    },
    [apiBase, project, viewerName, editEmoji, getEmojiKey, rememberEmojiId, refreshComments]
  );
  const emojiOf = useCallback(
    (c: Comment) => withOwnEmoji(c.emoji ?? [], emojiEdits.get(c.id), { id: emojiId, name: viewerName }),
    [emojiEdits, emojiId, viewerName]
  );

  // What the viewer has not read yet: a white dot on the annotation's pin. An open popover reads
  // its thread, also what arrives while it is open; the panel's thread page does the same.
  const { unseen: unseenAnnotationIds, unseenReplies, markSeen: markThreadSeen } = useSeen(
    commentsConfig?.project ?? "",
    realComments,
    viewer.name,
    ownTokens
  );
  const unseenReplyIds = withReplies && !touring ? unseenReplies : NO_REPLIES;
  const markRealSeen = useCallback(
    (threadId: string) => markThreadSeen((c) => inThread(c, threadId)),
    [markThreadSeen, inThread]
  );
  // Reading a sample is not reading the project's feedback.
  const markSeen = touring ? NOTHING_TO_MARK : markRealSeen;
  useEffect(() => {
    if (activeAnnotationId) markSeen(activeAnnotationId);
  }, [activeAnnotationId, markSeen]);

  // The thread that is open, on its pin or in the panel, puts the viewer in the variants it was
  // written in, once: they stay on after it closes, and going back to a thread that stayed open
  // behind a pin doesn't take the viewer's changes away. What it could not apply yet goes with it.
  const [panelThreadId, setPanelThreadId] = useState<string | null>(null);
  const appliedThreadsRef = useRef(new Set<string>());
  const pendingThreadRef = useRef<string | null>(null);
  useEffect(() => {
    const open = touring ? [] : [activeAnnotationId, panelThreadId].filter((id): id is string => id !== null);
    for (const id of appliedThreadsRef.current) {
      if (!open.includes(id)) appliedThreadsRef.current.delete(id);
    }
    if (pendingThreadRef.current !== null && !open.includes(pendingThreadRef.current)) {
      pendingThreadRef.current = null;
      clearPendingVariants();
    }
    // The newest: a pin opens over the panel's thread.
    const id = open[0];
    if (id === undefined || appliedThreadsRef.current.has(id)) return;
    // Open before the first poll came back: read once the comments are there.
    const values = threadVariants(realComments.filter((c) => inThread(c, id)));
    if (!values.size) return;
    appliedThreadsRef.current.add(id);
    clearPendingVariants();
    pendingThreadRef.current = id;
    pendingPinRouteRef.current = id === activeAnnotationId ? routeRef.current : null;
    pendingVariantsRef.current = values;
    applyPendingVariants();
  }, [touring, activeAnnotationId, panelThreadId, realComments, inThread, applyPendingVariants, clearPendingVariants]);

  // The tour's stand-ins for the project's data. Nothing until the anchors are known, so the
  // pins don't first appear parked. Everything that reads the context gets them, so the tour
  // shows the real pins, panel and threads; the network stops at `useComments`.
  const sample = useMemo(
    () =>
      touring
        ? tourSample({ labels, route: currentRoute, anchors, comments: commentsOn })
        : null,
    [touring, labels, currentRoute, anchors, commentsOn]
  );
  const shownAnnotations = sample ? sample.annotations : annotations;
  const { allComments, allReplies } = useMemo(() => {
    // Newest first: what the viewer wrote tops the panel's list.
    const all = sample ? [...tourComments.slice().reverse(), ...sample.comments] : realComments;
    return { allComments: all.filter((c) => !c.parentId), allReplies: all.filter((c) => c.parentId) };
  }, [sample, tourComments, realComments]);

  // Also with replies off: deleting a comment takes replies from when they were on.
  const replyCount = useCallback(
    (id: string) => (touring ? allReplies : threadedComments).filter((c) => c.parentId === id).length,
    [touring, allReplies, threadedComments]
  );

  // Typed and not sent, so closing the panel or placing feedback doesn't throw it away. A ref: only
  // a composer that opens reads it. Not in the tour, whose samples can sit on a real thread's element.
  const draftsRef = useRef(new Map<string, string>());
  const getDraft = useCallback((key: string) => (touringRef.current ? "" : draftsRef.current.get(key) ?? ""), []);
  const setDraft = useCallback((key: string, text: string) => {
    if (touringRef.current) return;
    if (text) draftsRef.current.set(key, text);
    else draftsRef.current.delete(key);
  }, []);

  const currentContext = contextStack.length > 0
    ? contextStack[contextStack.length - 1]
    : currentRoute;

  const currentAnnotations = useMemo(
    () =>
      shownAnnotations.filter(
        (a) =>
          matchRoute(a.target, currentContext) ||
          a.target === "global"
      ),
    [shownAnnotations, currentContext]
  );

  // Without a pick it follows the annotations: a project may load them after mount.
  // The changes are only a view of the overview: small, they have a pane of their own.
  const panelView: PanelView = !commentsConfig?.enabled
    ? pickedView === "changes" ? pickedView : "annotations"
    : pickedView ?? (shownAnnotations.length > 0 ? "annotations" : "feedback");

  panelViewRef.current = panelView;

  const value = useMemo<AnnotationContextValue>(
    () => ({
      // The tour shows pins, also to a viewer who hid them. Their choice stays as it is.
      annotationMode: annotationMode || touring,
      setAnnotationMode,
      panelOpen,
      panelView,
      setPanelOpen,
      panelExpanded,
      setPanelExpanded,
      pageCovered,
      setOverviewMounted,
      activeAnnotationId,
      setActiveAnnotationId,
      openStack,
      showStack,
      stackedIds,
      setStackedIds,
      hoveredAnnotationId,
      setHoveredAnnotationId,
      inspectorActive,
      setInspectorActive,
      currentAnnotations,
      allAnnotations: shownAnnotations,
      pushContext,
      popContext,
      labels,
      settings,
      commentsConfig: commentsConfig?.enabled ? commentsConfig : null,
      project,
      allComments,
      allReplies,
      replyCount,
      emojiOf,
      emojiId,
      setEmoji,
      unseenReplyIds,
      getDraft,
      setDraft,
      commentsLoading: !touring && commentsLoading,
      commentsError: touring ? null : commentsError,
      refreshComments,
      unseenAnnotationIds,
      markSeen,
      threadIdOf,
      firstIdOf,
      announce,
      isOwnComment,
      rememberOwnComment,
      sendFeedback,
      retryComment: deliverComment,
      settleFailedComment,
      discardComment,
      deleteComment,
      deletedCommentIds,
      currentRoute,
      registeredMarkerIds: touring ? NO_MARKERS : registeredMarkerIds,
      componentsOnPage,
      registerMarkerId,
      unregisterMarkerId,
      registerVariants,
      describeVariants,
      setPanelThreadId,
      threadVariantsApplied,
      openThreadOnPage,
      language,
      viewer,
      setViewerName,
      setViewerLanguage,
      setViewerShowMarkers,
      showResolvedPins,
      setViewerShowResolved,
      tourStep,
      setTourStep,
      startTour,
      endTour,
      abandonTour,
      tourPractised,
      addTourComment,
    }),
    [
      annotationMode,
      setAnnotationMode,
      panelOpen,
      panelView,
      panelExpanded,
      pageCovered,
      activeAnnotationId,
      openStack,
      stackedIds,
      hoveredAnnotationId,
      inspectorActive,
      currentAnnotations,
      shownAnnotations,
      pushContext,
      popContext,
      labels,
      settings,
      commentsConfig,
      project,
      allComments,
      allReplies,
      replyCount,
      emojiOf,
      emojiId,
      setEmoji,
      unseenReplyIds,
      getDraft,
      setDraft,
      commentsLoading,
      commentsError,
      refreshComments,
      unseenAnnotationIds,
      markSeen,
      threadIdOf,
      firstIdOf,
      announce,
      isOwnComment,
      rememberOwnComment,
      sendFeedback,
      deliverComment,
      settleFailedComment,
      discardComment,
      deleteComment,
      deletedCommentIds,
      currentRoute,
      registeredMarkerIds,
      componentsOnPage,
      registerMarkerId,
      unregisterMarkerId,
      registerVariants,
      describeVariants,
      threadVariantsApplied,
      openThreadOnPage,
      language,
      viewer,
      setViewerName,
      setViewerLanguage,
      setViewerShowMarkers,
      showResolvedPins,
      setViewerShowResolved,
      touring,
      tourStep,
      startTour,
      endTour,
      abandonTour,
      tourPractised,
      addTourComment,
    ]
  );

  return React.createElement(
    AnnotationContext.Provider,
    { value },
    children,
    mounted && commentsConfig?.enabled ? React.createElement(Inspector) : null,
    mounted && commentsConfig?.enabled ? React.createElement(FeedbackToasts) : null,
    mounted ? React.createElement(FeedbackMarkers) : null,
    mounted && commentsConfig?.enabled
      ? React.createElement(
          "p",
          { className: "orbit-root orbit-sr-only orbit-sr-only--pinned", role: "status", lang: language },
          announcement
        )
      : null,
    mounted ? React.createElement(AutoAnnotationMarkers) : null
  );
}
