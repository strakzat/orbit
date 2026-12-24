import React, { useState, useRef, useCallback, useEffect, useLayoutEffect } from "react";
import { useAnnotations } from "../context/use-annotations";
import { useAnnotationStyles } from "../styles/inject";
import { useRowReplies } from "../hooks/use-row-replies";
import { usePaged } from "../hooks/use-paged";
import { pageOf, scrollFor, useRememberedScroll, type ScrollMemory } from "../hooks/use-remembered-scroll";
import { cx } from "../utils/cx";
import { useStableId } from "../utils/use-stable-id";
import { findElementByAnnotationId } from "../utils/find-element";
import { isOnPage, matchRoute, navigateTo } from "../utils/route-matching";
import { STATUS_SLUGS } from "../styles/tokens";
import { MaximizeIcon, XIcon, SearchIcon } from "../icons";
import { TYPE_ICONS } from "../constants";
import { fill } from "../labels";
import { AnnotationCard } from "./annotation-card";
import { FeedbackRow } from "./feedback-row";
import { StatusIcon } from "./status-pill";
import { ThreadPage, panelThreadOf, type PanelThread } from "./thread-page";
import { Overview } from "./overview";
import { Spotlight } from "./spotlight";
import type { Comment, AnnotationType, PanelView } from "../types";

// The panel can be rendered on the server, where a layout effect warns.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const ALL_TYPES: AnnotationType[] = [
  "documentation", "pro", "question", "con", "suggestion", "critical", "user-insight",
];
const ALL_STATUSES: Comment["status"][] = ["Open", "In behandeling", "In review", "Opgelost", "Afgewezen"];
// Only a filter once there is something with it: most projects never see these two, nor all types.
const RARE_STATUSES: Comment["status"][] = ["In review", "Afgewezen"];
const UNRESOLVED: Comment["status"][] = ["Open", "In behandeling", "In review"];

/**
 * The two panels over the rail, the annotations and the feedback, each under its own button and in
 * the same place. Both stay mounted while closed, so each keeps its own tab, filters and search.
 */
export function AnnotationPanel() {
  useAnnotationStyles();
  const { commentsConfig, setPanelExpanded } = useAnnotations();
  // A thread opened from the overview is read in the panel, beside what it is about.
  const [asked, setAsked] = useState<AskedThread | null>(null);
  const settle = useCallback(() => setAsked(null), []);
  const list = (view: PanelView) =>
    React.createElement(PanelList, { view, asked: asked?.view === view ? asked : null, onSettled: settle });
  return React.createElement(
    React.Fragment,
    null,
    list("annotations"),
    commentsConfig && list("feedback"),
    React.createElement(Overview, {
      onOpenThread: (view: PanelView, thread: PanelThread) => {
        setAsked({ view, thread });
        setPanelExpanded(false);
      },
    })
  );
}

interface AskedThread {
  view: PanelView;
  thread: PanelThread;
}

interface PanelListProps {
  view: PanelView;
  /** Opens on this thread, whose Back goes to the overview it came from. */
  asked: AskedThread | null;
  /** That thread was left. */
  onSettled: () => void;
}

function PanelList({ view, asked, onSettled }: PanelListProps) {

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const {
    panelOpen: anyOpen,
    panelView,
    setPanelOpen,
    panelExpanded,
    setPanelExpanded,
    activeAnnotationId,
    setActiveAnnotationId,
    hoveredAnnotationId,
    currentAnnotations,
    allAnnotations,
    labels,
    settings,
    commentsConfig,
    allComments: allFeedback,
    allReplies,
    unseenReplyIds,
    threadIdOf,
    commentsLoading: feedbackLoading,
    commentsError: feedbackError,
    currentRoute,
    componentsOnPage,
    language,
    inspectorActive,
    tourStep,
    threadVariantsApplied,
  } = useAnnotations();

  const panelOpen = anyOpen && panelView === view && !panelExpanded;
  const [tab, setTab] = useState<"page" | "all">("page");
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<Set<AnnotationType>>(new Set());
  const [statusFilter, setStatusFilter] = useState<Set<Comment["status"]>>(new Set(UNRESOLVED));
  const panelRef = useRef<HTMLDivElement>(null);
  // Where each list stood, kept while the panel is closed: it opens there again. Each tab
  // its own, and "Deze pagina" per route, as it is another list on another page.
  const scrolls = useRef(new Map<string, ScrollMemory>());
  const scrollKey = tab === "page" ? `page:${pageOf(currentRoute)}` : "all";
  const listScroll = useRememberedScroll<HTMLDivElement>(scrollFor(scrolls.current, scrollKey));
  const activeCardRef = useRef<HTMLDivElement>(null);
  const searchId = useStableId("orbit-search");

  // A thread opened from a card is a page of the panel, pushed over the list.
  const {
    page: thread,
    isOpen: threadOpen,
    backRef,
    open: openPage,
    replace: setThread,
    back,
    openerRef,
  } = usePaged<PanelThread>(panelRef);

  // The spotlight the inspector picks with: on the card under the mouse, and on the open thread's
  // element for as long as it is open. "This one" looks the same wherever it is said. The hovered
  // card by its key, so a card that leaves the list under the mouse (a filter, the poll) takes
  // its spotlight with it, without a mouseleave.
  const [hover, setHover] = useState<{ key: string; el: HTMLElement | null } | null>(null);
  const [threadEl, setThreadEl] = useState<HTMLElement | null>(null);

  // Before the paint: the panel comes up on the thread, without the list sliding away first.
  useIsomorphicLayoutEffect(() => {
    if (asked) openPage(asked.thread, null);
  }, [asked, openPage]);
  const goBack = useCallback(() => {
    if (asked) setPanelExpanded(true);
    else back();
  }, [asked, back, setPanelExpanded]);

  const openThread = (next: PanelThread, opener: HTMLElement) => {
    setHover(null);
    // One place to read it: a popover open on the page closes.
    setActiveAnnotationId(null);
    openPage(next, opener);
  };

  // The panel stays mounted while it's closed, so what was filtered before a replay of the tour
  // would hide its samples. After it, a type picked among them may not be among the project's.
  useEffect(() => {
    if (tourStep === "panel") {
      setSearchQuery("");
      setStatusFilter(new Set(UNRESOLVED));
    }
    if (tourStep === "panel" || tourStep === null) setTypeFilter(new Set());
  }, [tourStep]);

  // A closed panel opens on the list again.
  useEffect(() => {
    if (!panelOpen) {
      back();
      setHover(null);
      onSettled();
    }
  }, [panelOpen]);

  // The open thread's element, also after the panel took the viewer to its page. Looked for until
  // it's there: a route renders a frame later, and a variant when the project gets to it. Scrolled
  // into view, then held in the spotlight.
  useEffect(() => {
    if (!threadOpen || !thread) {
      setThreadEl(null);
      return;
    }
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(look);
    });
    function look() {
      frame = 0;
      const el =
        thread!.kind === "annotation"
          ? findElementByAnnotationId(thread!.annotation.elementId || thread!.annotation.id)
          : findElementByAnnotationId(thread!.annotationId, thread!.label || undefined);
      setThreadEl(el);
      if (!el) return;
      observer.disconnect();
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    observer.observe(document.body, { childList: true, subtree: true });
    frame = requestAnimationFrame(look);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
    // Again after a variant: the element may only exist in the one the thread was written in.
  }, [threadOpen, thread, currentRoute, threadVariantsApplied]);

  const { panelWidth, panelHeight } = settings;
  const title =
    view === "feedback" ? labels.viewFeedback : commentsConfig ? labels.viewAnnotations : labels.panelTitleAnnotations;

  // Auto-scroll to active annotation card
  useEffect(() => {
    if (activeAnnotationId && activeCardRef.current) {
      activeCardRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [activeAnnotationId]);

  const close = useCallback(() => {
    // Move focus out before unmounting, and hand it back to the rail's button that
    // opened the panel rather than dropping it at the top of the document.
    setPanelOpen(false);
    document.querySelector<HTMLElement>(`[data-annotation-button="${view}"]`)?.focus();
  }, [setPanelOpen, view]);

  useEffect(() => {
    if (!panelOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && panelRef.current?.contains(document.activeElement)) {
        // In a thread, Escape goes back a page; on the list it closes the panel.
        if (threadOpen) goBack();
        else close();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [panelOpen, close, goBack, threadOpen]);

  const replies = useRowReplies();

  // Resolved feedback someone replied to since shows whatever the filter says. Read, it stays until
  // the panel closes: gone at once, Back would have no card to go to.
  const newsRef = useRef(new Set<string>());
  if (!panelOpen) newsRef.current.clear();
  else
    for (const c of allReplies) {
      if (c.parentId && unseenReplyIds.has(c.id)) newsRef.current.add(c.parentId);
    }
  const passesStatus = (c: Comment) =>
    statusFilter.size === 0 || statusFilter.has(c.status in STATUS_SLUGS ? c.status : "Open") || newsRef.current.has(c.id);

  if (!mounted || !panelOpen) return null;

  const sourceAnnotations = tab === "page" ? currentAnnotations : allAnnotations;
  const filtered = sourceAnnotations.filter((a) => {
    if (typeFilter.size > 0 && !typeFilter.has(a.type ?? "documentation")) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (!a.title.toLowerCase().includes(q) && !a.body.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const pageFeedback = allFeedback.filter((c) => isOnPage(c, currentRoute, componentsOnPage));
  const sourceFeedback = tab === "page" ? pageFeedback : allFeedback;
  const filteredFeedback = sourceFeedback.filter((c) => {
    if (!passesStatus(c)) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      if (
        !c.comment.toLowerCase().includes(q) &&
        !c.auteur.toLowerCase().includes(q) &&
        !(c.label ?? "").toLowerCase().includes(q)
      ) return false;
    }
    return true;
  });

  const tabs = [
    {
      key: "page" as const,
      label: labels.tabCurrentPage,
      count: view === "annotations" ? currentAnnotations.length : pageFeedback.filter(passesStatus).length,
      unseen: view === "feedback" && pageFeedback.some((c) => !!replies.get(c.id)?.unseen),
    },
    {
      key: "all" as const,
      label: labels.tabAll,
      count: view === "annotations" ? allAnnotations.length : allFeedback.filter(passesStatus).length,
      // Only what the other tab doesn't have: this one is where to look for it.
      unseen: view === "feedback" && allFeedback.some((c) => !!replies.get(c.id)?.unseen && !pageFeedback.includes(c)),
    },
  ];

  // No title: the panel's name is its button on the rail, which is lit, and its aria-label. The panel
  // doesn't drag: it stays above the button that opens it.
  //
  // Two toggle buttons rather than an ARIA tablist: a tablist announces arrow-key
  // navigation, and we would be claiming a keyboard contract we do not implement.
  const header = React.createElement(
    "div",
    { className: "orbit-panel__header" },
    React.createElement(
      "div",
      { className: "orbit-tabs" },
      ...tabs.map((t) =>
        React.createElement(
          "button",
          {
            key: t.key,
            type: "button",
            className: cx("orbit-tab", tab === t.key && "orbit-tab--active"),
            onClick: () => setTab(t.key),
            "aria-pressed": tab === t.key,
          },
          t.label,
          React.createElement("span", { className: "orbit-tab__count" }, t.count),
          // New replies behind the tab you are not on; on it, the rows say so.
          t.unseen &&
            tab !== t.key &&
            React.createElement(
              "span",
              { className: "orbit-tab__dot" },
              React.createElement("span", { className: "orbit-sr-only" }, `, ${labels.markerUnseen}`)
            )
        )
      )
    ),
    React.createElement(
      "button",
      {
        type: "button",
        className: "orbit-icon-button",
        "data-orbit-enlarge": "",
        // The tour's samples are on this page: there is nothing to look over.
        disabled: tourStep !== null,
        title: labels.overviewEnlarge,
        "aria-label": labels.overviewEnlarge,
        onClick: () => setPanelExpanded(true),
      },
      React.createElement(MaximizeIcon, { size: 16 })
    ),
    React.createElement(
      "button",
      {
        type: "button",
        className: "orbit-icon-button",
        onClick: close,
        "aria-label": labels.closePanel,
      },
      React.createElement(XIcon, { size: 16 })
    )
  );

  const search = React.createElement(
    "div",
    { className: "orbit-search" },
    React.createElement(
      "label",
      { className: "orbit-sr-only", htmlFor: searchId },
      view === "feedback" ? labels.searchFeedbackPlaceholder : labels.searchPlaceholder
    ),
    React.createElement(
      "span",
      { className: "orbit-search__icon" },
      React.createElement(SearchIcon, { size: 14 })
    ),
    React.createElement("input", {
      id: searchId,
      className: "orbit-input",
      type: "search",
      placeholder: view === "feedback" ? labels.searchFeedbackPlaceholder : labels.searchPlaceholder,
      value: searchQuery,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSearchQuery(e.target.value),
    })
  );

  const filters = React.createElement(
    "div",
    { className: "orbit-filters" },
    ...(view === "annotations"
      ? ALL_TYPES.filter((t) => typeFilter.has(t) || allAnnotations.some((a) => (a.type ?? "documentation") === t)).map((t) => {
          const isOn = typeFilter.has(t);
          const Icon = TYPE_ICONS[t];
          return React.createElement(
            "button",
            {
              key: t,
              type: "button",
              className: cx("orbit-filter", isOn && "orbit-filter--active"),
              "data-orbit-type": t,
              "aria-pressed": isOn,
              onClick: () =>
                setTypeFilter((prev) => {
                  const next = new Set(prev);
                  if (next.has(t)) next.delete(t);
                  else next.add(t);
                  return next;
                }),
            },
            React.createElement(Icon, { size: 12 }),
            t.charAt(0).toUpperCase() + t.slice(1)
          );
        })
      : ALL_STATUSES.filter(
          (s) => !RARE_STATUSES.includes(s) || allFeedback.some((c) => c.status === s)
        ).map((s) => {
          const isOn = statusFilter.has(s);
          return React.createElement(
            "button",
            {
              key: s,
              type: "button",
              className: cx("orbit-filter", isOn && "orbit-filter--active"),
              "data-orbit-status": STATUS_SLUGS[s],
              "aria-pressed": isOn,
              onClick: () =>
                setStatusFilter((prev) => {
                  const next = new Set(prev);
                  if (next.has(s)) next.delete(s);
                  else next.add(s);
                  return next;
                }),
            },
            React.createElement(StatusIcon, { status: s, size: 12 }),
            labels.status[s]
          );
        })
    )
  );

  const annotationList = React.createElement(
    "div",
    { ref: listScroll.ref, onScroll: listScroll.onScroll, className: "orbit-list" },
    filtered.length === 0
      ? React.createElement("p", { className: "orbit-empty", role: "status" }, labels.noResults)
      : filtered.map((annotation) =>
          React.createElement(
            "div",
            {
              key: annotation.id,
              ref: annotation.id === activeAnnotationId ? activeCardRef : undefined,
            },
            React.createElement(AnnotationCard, {
              annotation,
              isActive: annotation.id === activeAnnotationId,
              isHovered: annotation.id === hoveredAnnotationId,
              hidePage: tab === "page",
              // The card is the index; the thread opens as the panel's next page,
              // and the element on the page is pointed at.
              onSelect: (e: React.MouseEvent<HTMLElement>) => {
                openThread({ kind: "annotation", annotation }, e.currentTarget);
                // On another route, go there too: the thread then points at its element.
                if (
                  annotation.target !== "global" &&
                  !matchRoute(annotation.target, currentRoute)
                ) {
                  navigateTo(annotation.target);
                }
              },
              // The spotlight, not the pin's quiet hover: from the panel it has to be as
              // clear where on the page the card is.
              onHoverStart: () =>
                setHover({
                  key: `a:${annotation.id}`,
                  el: findElementByAnnotationId(annotation.elementId || annotation.id),
                }),
              onHoverEnd: () => setHover(null),
            })
          )
        )
  );

  // With replies on, feedback on an annotation is a reply to it: its thread is the annotation's.
  const threadOf = (c: Comment): PanelThread => {
    const annotation = commentsConfig?.replies && allAnnotations.find((a) => a.id === c.annotationId);
    return annotation ? { kind: "annotation", annotation } : panelThreadOf(c, threadIdOf(c));
  };

  const feedbackEmpty =
    feedbackLoading && filteredFeedback.length === 0
      ? { message: labels.feedbackLoading, isError: false }
      : feedbackError && filteredFeedback.length === 0
        ? { message: labels.feedbackError, isError: true }
        : filteredFeedback.length === 0
          ? { message: labels.feedbackEmpty, isError: false }
          : null;

  const feedbackList = React.createElement(
    "div",
    { ref: listScroll.ref, onScroll: listScroll.onScroll, className: "orbit-list" },
    feedbackEmpty
      ? React.createElement(
          "p",
          {
            className: cx("orbit-empty", feedbackEmpty.isError && "orbit-empty--error"),
            role: feedbackEmpty.isError ? "alert" : "status",
          },
          feedbackEmpty.message
        )
      : filteredFeedback.map((c: Comment) =>
          React.createElement(FeedbackRow, {
            key: c.id,
            comment: c,
            replies: replies.get(c.id),
            hidePage: tab === "page",
            isActive:
              activeAnnotationId !== null &&
              (c.annotationId === activeAnnotationId || threadIdOf(c) === activeAnnotationId),
            // Same model as an annotation card: the thread is the panel's next page.
            onSelect: c.annotationId
              ? (e: React.MouseEvent<HTMLElement>) => {
                  openThread(threadOf(c), e.currentTarget);
                  // Feedback on a component is on every page the component is on: no need to go back.
                  if (c.pagina && !isOnPage(c, currentRoute, componentsOnPage)) navigateTo(c.pagina);
                }
              : undefined,
            onHoverStart: c.annotationId
              ? () => setHover({ key: `f:${c.id}`, el: findElementByAnnotationId(c.annotationId!, c.label) })
              : undefined,
            onHoverEnd: () => setHover(null),
          })
        )
  );

  // The spotlight is the panel's sibling, not its child: the panel's pages move with
  // transforms, and a fixed layer inside them would move along.
  // While picking, the inspector's spotlight is the only one.
  const hovered =
    hover &&
    (view === "annotations"
      ? filtered.some((a) => `a:${a.id}` === hover.key)
      : filteredFeedback.some((c) => `f:${c.id}` === hover.key));
  const lit = inspectorActive ? null : threadOpen ? threadEl : hovered ? hover.el : null;
  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      {
        ref: panelRef,
        className: cx("orbit-root", "orbit-panel", "orbit-glass-pane", "orbit-animate-in"),
        // Bottom right above the rail, by the stylesheet; only the project's size is inline.
        style: { width: panelWidth, height: panelHeight },
        role: "complementary",
        "aria-label": title,
        lang: language,
      },
      // Two pages over each other: the list, and the thread pushed over it. The one out of view is
      // hidden by the stylesheet once it has slid away, so it is out of the tab order too.
      React.createElement(
        "div",
        { className: cx("orbit-panel__page", "orbit-panel__page--list", !threadOpen && "orbit-panel__page--in") },
        header,
        search,
        filters,
        view === "annotations" ? annotationList : feedbackList
      ),
      React.createElement(
        "div",
        {
          className: cx("orbit-panel__page", "orbit-panel__page--thread", threadOpen && "orbit-panel__page--in"),
          role: "region",
          "aria-label": thread
            ? thread.kind === "annotation" ? thread.annotation.title : thread.label || thread.annotationId
            : undefined,
        },
        thread &&
          React.createElement(ThreadPage, {
            // A new thread is a new page: its comments start empty rather than the last one's.
            key: thread.kind === "annotation" ? `a:${thread.annotation.id}` : `f:${thread.id}`,
            thread,
            backLabel: asked ? labels.overview : title,
            backRef,
            onBack: goBack,
            onClose: close,
            onGone: () => {
              // Its card went with it, so the focus goes to the list it was in.
              // Not if the viewer is outside the panel: someone else can have deleted it.
              const isHere = panelRef.current?.contains(document.activeElement);
              openerRef.current = isHere
                ? panelRef.current!.querySelector<HTMLElement>(".orbit-tab--active")
                : null;
              if (isHere) return goBack();
              // Nor is the overview put over the page they are working in.
              onSettled();
              back();
            },
            onOpenInstance: (c: Comment) => {
              setThread(threadOf(c));
              if (c.pagina && !isOnPage(c, currentRoute, componentsOnPage)) navigateTo(c.pagina);
            },
          })
      )
    ),
    React.createElement(Spotlight, { el: lit, still: threadOpen })
  );
}
