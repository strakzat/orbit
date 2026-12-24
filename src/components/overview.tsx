import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAnnotations } from "../context/use-annotations";
import { useRememberedScroll, scrollFor, type ScrollMemory } from "../hooks/use-remembered-scroll";
import { useRowReplies } from "../hooks/use-row-replies";
import { TYPE_ICONS, ORBIT_UI_ATTR } from "../constants";
import { CheckIcon, ChevronRightIcon, LinkIcon, MinimizeIcon, SearchIcon, XIcon } from "../icons";
import { fill } from "../labels";
import { STATUS_SLUGS } from "../styles/tokens";
import { cx } from "../utils/cx";
import { annotationsByPage, clearOverviewParam, feedbackByPage, overviewLink, takeOverviewLink } from "../utils/overview";
import { isOnPage, matchRoute, navigateTo } from "../utils/route-matching";
import { isOpen } from "../utils/threads";
import { useStableId } from "../utils/use-stable-id";
import { AnnotationCard } from "./annotation-card";
import { FeedbackRow } from "./feedback-row";
import { StatusIcon } from "./status-pill";
import { panelThreadOf, type PanelThread } from "./thread-page";
import type { Annotation, AnnotationType, Comment, CommentStatus, PanelView } from "../types";

const COPIED_MS = 2000;
// Done first, as progress reads.
const PROGRESS: CommentStatus[] = ["Opgelost", "Afgewezen", "In review", "In behandeling", "Open"];

/** A status someone added in Notion counts as open, as it does everywhere. */
const statusOf = (c: Comment): CommentStatus => (c.status in STATUS_SLUGS ? c.status : "Open");

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

interface OverviewProps {
  /** Reads a thread in the panel, whose Back comes back here. */
  onOpenThread: (view: PanelView, thread: PanelThread) => void;
}

/**
 * The panel, enlarged over the whole frame: everything on every page, written out. The rail stays, and
 * its two buttons switch between the views; anything else there leaves it. Mounted while it's closed,
 * so its search, filters and place are there when it opens again.
 */
export function Overview({ onOpenThread }: OverviewProps) {
  const {
    panelOpen,
    panelExpanded,
    setPanelExpanded,
    setOverviewMounted,
    panelView,
    setPanelOpen,
    allAnnotations,
    allComments,
    commentsConfig,
    commentsLoading,
    commentsError,
    componentsOnPage,
    currentRoute,
    threadIdOf,
    labels,
    language,
    settings,
    viewer,
    tourStep,
  } = useAnnotations();

  const [search, setSearch] = useState<Record<PanelView, string>>({ annotations: "", feedback: "" });
  const [types, setTypes] = useState<ReadonlySet<AnnotationType>>(new Set());
  const [statuses, setStatuses] = useState<ReadonlySet<CommentStatus>>(new Set());
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const minimizeRef = useRef<HTMLButtonElement>(null);
  // The row a thread was opened from: the focus is there again on the way back.
  const openedRef = useRef<string | null>(null);
  const scrolls = useRef(new Map<string, ScrollMemory>());
  const scroll = useRememberedScroll<HTMLDivElement>(scrollFor(scrolls.current, panelView));
  const searchId = useStableId("orbit-overview-search");
  const replies = useRowReplies();

  useEffect(() => {
    setOverviewMounted(true);
    clearOverviewParam();
    return () => setOverviewMounted(false);
  }, [setOverviewMounted]);

  // From a link. On a first visit the tour goes first.
  const isTourFirst = tourStep !== null || (settings.tour && !viewer.tourSeen);
  useEffect(() => {
    const view = isTourFirst ? null : takeOverviewLink();
    if (!view) return;
    setPanelOpen(true, view);
    setPanelExpanded(true);
  }, [isTourFirst, setPanelOpen, setPanelExpanded]);

  // Closed or switched, that thread was left for something else than the way back.
  useEffect(() => {
    openedRef.current = null;
  }, [panelOpen, panelView]);

  const minimize = useCallback(() => {
    setPanelExpanded(false);
    requestAnimationFrame(() => document.querySelector<HTMLElement>("[data-orbit-enlarge]")?.focus());
  }, [setPanelExpanded]);

  useEffect(() => {
    if (!panelExpanded) return;
    const row = openedRef.current
      ? Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-orbit-row]") ?? []).find(
          (el) => el.dataset.orbitRow === openedRef.current
        )
      : undefined;
    openedRef.current = null;
    (row?.querySelector<HTMLElement>("button") ?? minimizeRef.current)?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      minimize();
    };
    // Without a frame the page can't be made inert: tabbed into, it has to be in sight.
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el && el !== document.body && !el.closest(`.orbit-root, [${ORBIT_UI_ATTR}], [data-sonner-toaster]`)) {
        setPanelExpanded(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [panelExpanded, minimize, setPanelExpanded]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const query = search[panelView].trim().toLowerCase();
  const has = (...texts: (string | undefined)[]) => !query || texts.some((t) => t?.toLowerCase().includes(query));

  const annotationGroups = useMemo(
    () => (panelExpanded ? annotationsByPage(allAnnotations, allComments) : []),
    [panelExpanded, allAnnotations, allComments]
  );

  if (!panelExpanded) return null;

  const feedback = panelView === "feedback";
  const row = (key: string, child: React.ReactElement) =>
    React.createElement("div", { key, "data-orbit-row": key }, child);

  const openAnnotation = (annotation: Annotation) => {
    openedRef.current = `a:${annotation.id}`;
    onOpenThread(panelView, { kind: "annotation", annotation });
    if (annotation.target !== "global" && !matchRoute(annotation.target, currentRoute)) navigateTo(annotation.target);
  };
  const openComment = (c: Comment) => {
    openedRef.current = `f:${c.id}`;
    // With replies on, feedback on an annotation is a reply to it: its thread is the annotation's.
    const annotation = commentsConfig?.replies && allAnnotations.find((a) => a.id === c.annotationId);
    onOpenThread(panelView, annotation ? { kind: "annotation", annotation } : panelThreadOf(c, threadIdOf(c)));
    if (c.pagina && !isOnPage(c, currentRoute, componentsOnPage)) navigateTo(c.pagina);
  };

  const feedbackRow = (c: Comment) =>
    row(
      `f:${c.id}`,
      React.createElement(FeedbackRow, {
        comment: c,
        replies: replies.get(c.id),
        hidePage: true,
        isActive: false,
        onSelect: c.annotationId ? () => openComment(c) : undefined,
      })
    );

  const group = (page: string | null, count: number, children: React.ReactNode) => {
    const name =
      page === null ? labels.overviewEverywhere : page.replace(/^\/(?=.)/, "").replace(/\//g, " / ").replace(/^ \/ $/, "");
    return React.createElement(
      "section",
      { key: page ?? "*", className: "orbit-overview__group" },
      React.createElement(
        "h2",
        { className: "orbit-overview__page" },
        page === "/" ? labels.placeHome : name,
        count > 0 && React.createElement("span", { className: "orbit-tab__count", "aria-hidden": true }, count)
      ),
      children
    );
  };

  /** Feedback under an annotation, folded: the annotations are what this view is about. */
  const fold = (key: string, comments: Comment[], text: string, isOfPage?: boolean) => {
    if (!comments.length) return null;
    const open = comments.filter((c) => isOpen(c.status)).length;
    return React.createElement(
      "details",
      {
        key: `fold:${key}`,
        className: cx("orbit-overview__fold", isOfPage && "orbit-overview__fold--page"),
        open: unfolded.has(key),
        onToggle: (e: React.SyntheticEvent<HTMLDetailsElement>) => {
          const isUnfolded = e.currentTarget.open;
          setUnfolded((prev) => (prev.has(key) === isUnfolded ? prev : toggled(prev, key)));
        },
      },
      React.createElement(
        "summary",
        { className: "orbit-overview__summary" },
        React.createElement(ChevronRightIcon, { size: 14 }),
        fill(text, { count: comments.length, open })
      ),
      ...comments.map(feedbackRow)
    );
  };

  const empty = (text: string, isError?: boolean) =>
    React.createElement(
      "p",
      { className: cx("orbit-empty", isError && "orbit-empty--error"), role: isError ? "alert" : "status" },
      text
    );

  // ── Annotations ──
  const typeOf = (a: Annotation): AnnotationType => a.type ?? "documentation";
  const isFiltered = query !== "" || types.size > 0;
  const annotationSections = () => {
    const groups = annotationGroups
      .map((g) => ({
        ...g,
        annotations: g.annotations.filter(
          ({ annotation: a }) => (types.size === 0 || types.has(typeOf(a))) && has(a.title, a.body, a.author)
        ),
        other: isFiltered ? [] : g.other,
      }))
      .filter((g) => g.annotations.length + g.other.length > 0);
    if (!groups.length) return empty(labels.noResults);
    return groups.map((g) =>
      group(g.page, g.annotations.length, [
        ...g.annotations.map(({ annotation, feedback: own }, i) =>
          React.createElement(
            "div",
            { key: `${annotation.id}:${i}` },
            row(
              `a:${annotation.id}`,
              React.createElement(AnnotationCard, {
                annotation,
                isActive: false,
                isHovered: false,
                hidePage: true,
                onSelect: () => openAnnotation(annotation),
              })
            ),
            fold(annotation.id, own, labels.overviewFeedback)
          )
        ),
        fold(`page:${g.page ?? "*"}`, g.other, g.annotations.length ? labels.overviewOther : labels.overviewFeedback, true),
      ])
    );
  };

  // ── Feedback ──
  const count = (status: CommentStatus) => allComments.filter((c) => statusOf(c) === status).length;
  const done = allComments.filter((c) => !isOpen(c.status)).length;
  const feedbackSections = () => {
    const shown = allComments.filter(
      (c) => (statuses.size === 0 || statuses.has(statusOf(c))) && has(c.comment, c.auteur, c.label, c.component)
    );
    if (shown.length) return feedbackByPage(shown).map((g) => group(g.page, g.comments.length, g.comments.map(feedbackRow)));
    if (allComments.length) return empty(labels.noResults);
    if (commentsLoading) return empty(labels.feedbackLoading);
    return commentsError ? empty(labels.feedbackError, true) : empty(labels.feedbackEmpty);
  };
  const progress =
    feedback && allComments.length > 0
      ? React.createElement(
          "div",
          { className: "orbit-overview__progress" },
          React.createElement(
            "p",
            { className: "orbit-overview__total" },
            fill(labels.overviewDone, { done, total: allComments.length })
          ),
          // The filters under it say the same in words and numbers.
          React.createElement(
            "div",
            { className: "orbit-overview__bar", "aria-hidden": true },
            ...PROGRESS.filter((s) => count(s) > 0).map((s) =>
              React.createElement("span", { key: s, "data-orbit-status": STATUS_SLUGS[s], style: { flexGrow: count(s) } })
            )
          )
        )
      : null;

  const filter = (
    key: string,
    isOn: boolean,
    attr: Record<string, string>,
    icon: React.ReactNode,
    text: string,
    amount: number,
    onClick: () => void
  ) =>
    React.createElement(
      "button",
      {
        key,
        type: "button",
        className: cx("orbit-filter", isOn && "orbit-filter--active"),
        "aria-pressed": isOn,
        onClick,
        ...attr,
      },
      icon,
      text,
      React.createElement("span", { className: "orbit-overview__amount" }, amount)
    );
  const filters = feedback
    ? PROGRESS.slice()
        .reverse()
        .filter((s) => count(s) > 0 || statuses.has(s))
        .map((s) =>
          filter(
            s,
            statuses.has(s),
            { "data-orbit-status": STATUS_SLUGS[s] },
            React.createElement(StatusIcon, { status: s, size: 12 }),
            labels.status[s],
            count(s),
            () => setStatuses((prev) => toggled(prev, s))
          )
        )
    : (Object.keys(TYPE_ICONS) as AnnotationType[])
        .map((t) => ({ t, amount: allAnnotations.filter((a) => typeOf(a) === t).length }))
        .filter(({ t, amount }) => amount > 0 || types.has(t))
        .map(({ t, amount }) =>
          filter(
            t,
            types.has(t),
            { "data-orbit-type": t },
            React.createElement(TYPE_ICONS[t], { size: 12 }),
            t.charAt(0).toUpperCase() + t.slice(1),
            amount,
            () => setTypes((prev) => toggled(prev, t))
          )
        );

  const placeholder = feedback ? labels.searchFeedbackPlaceholder : labels.searchPlaceholder;
  // As on the rail: a view with nothing to list has no button.
  const views = [
    { key: "annotations" as const, label: labels.viewAnnotations, count: allAnnotations.length, on: !commentsConfig || allAnnotations.length > 0 },
    { key: "feedback" as const, label: labels.viewFeedback, count: allComments.length, on: !!commentsConfig },
  ].filter((v) => v.on || v.key === panelView);

  return React.createElement(
    "div",
    {
      ref,
      className: "orbit-root orbit-overview",
      // It grows out of the panel, which has the project's size.
      style: {
        "--orbit-overview-from-width": `${settings.panelWidth}px`,
        "--orbit-overview-from-height": `${settings.panelHeight}px`,
      } as React.CSSProperties,
      // Not modal: the rail under it still works.
      role: "dialog",
      "aria-label": commentsConfig ? labels.panelTitle : labels.panelTitleAnnotations,
      lang: language,
      [ORBIT_UI_ATTR]: "",
    },
    React.createElement(
      "div",
      { className: "orbit-panel__header" },
      React.createElement(
        "div",
        { className: "orbit-tabs" },
        ...views.map((v) =>
          React.createElement(
            "button",
            {
              key: v.key,
              type: "button",
              className: cx("orbit-tab", panelView === v.key && "orbit-tab--active"),
              "aria-pressed": panelView === v.key,
              onClick: () => setPanelOpen(true, v.key),
            },
            v.label,
            React.createElement("span", { className: "orbit-tab__count" }, v.count)
          )
        )
      ),
      React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-icon-button",
          title: labels.variantsCopyLink,
          "aria-label": labels.variantsCopyLink,
          onClick: () => {
            // Refused (no permission, no https): nothing was copied, so nothing says it was.
            navigator.clipboard?.writeText(overviewLink(panelView)).then(() => setCopied(true), () => {});
          },
        },
        React.createElement(copied ? CheckIcon : LinkIcon, { size: 16 })
      ),
      React.createElement("span", { className: "orbit-sr-only", role: "status" }, copied ? labels.variantsLinkCopied : ""),
      React.createElement(
        "button",
        {
          ref: minimizeRef,
          type: "button",
          className: "orbit-icon-button",
          title: labels.overviewMinimize,
          "aria-label": labels.overviewMinimize,
          onClick: minimize,
        },
        React.createElement(MinimizeIcon, { size: 16 })
      ),
      React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-icon-button",
          "aria-label": labels.close,
          onClick: () => {
            setPanelOpen(false);
            document.querySelector<HTMLElement>(`[data-annotation-button="${panelView}"]`)?.focus();
          },
        },
        React.createElement(XIcon, { size: 16 })
      )
    ),
    React.createElement(
      "div",
      // Another view is another page: its own place, from its own element.
      { key: panelView, ref: scroll.ref, onScroll: scroll.onScroll, className: "orbit-overview__scroll" },
      React.createElement(
        "div",
        { className: "orbit-overview__content" },
        progress,
        React.createElement(
          "div",
          { className: "orbit-search" },
          React.createElement("label", { className: "orbit-sr-only", htmlFor: searchId }, placeholder),
          React.createElement("span", { className: "orbit-search__icon" }, React.createElement(SearchIcon, { size: 14 })),
          React.createElement("input", {
            id: searchId,
            className: "orbit-input",
            type: "search",
            placeholder,
            value: search[panelView],
            onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
              const { value } = e.target;
              setSearch((prev) => ({ ...prev, [panelView]: value }));
            },
          })
        ),
        React.createElement("div", { className: "orbit-filters" }, ...filters),
        feedback ? feedbackSections() : annotationSections()
      )
    )
  );
}
