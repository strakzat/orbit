import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAnnotations } from "../context/use-annotations";
import { useOrbitFrame } from "../context/frame-context";
import { useThreadElement } from "../hooks/use-thread-element";
import { useRememberedScroll, scrollFor, type ScrollMemory } from "../hooks/use-remembered-scroll";
import { useRowReplies } from "../hooks/use-row-replies";
import { TYPE_ICONS, ORBIT_UI_ATTR } from "../constants";
import { CheckIcon, ExternalLinkIcon, LinkIcon, SearchIcon, XIcon } from "../icons";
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
import { PagePreview } from "./page-preview";
import { ThreadPage, panelThreadOf, type PanelThread } from "./thread-page";
import type { Annotation, AnnotationType, Comment, CommentStatus, PanelView } from "../types";

const COPIED_MS = 2000;
// Done first, as progress reads.
const PROGRESS: CommentStatus[] = ["Opgelost", "Afgewezen", "In review", "In behandeling", "Open"];
const COLUMNS: CommentStatus[] = ["Open", "In behandeling", "In review", "Opgelost", "Afgewezen"];
// A column once there is something in it, as its filter.
const RARE: CommentStatus[] = ["In review", "Afgewezen"];

/** What is read beside the list, and the row it is of. */
interface OpenThread {
  row: string;
  thread: PanelThread;
}

/** A status someone added in Notion counts as open, as it does everywhere. */
const statusOf = (c: Comment): CommentStatus => (c.status in STATUS_SLUGS ? c.status : "Open");

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(value)) next.add(value);
  return next;
}

interface OverviewProps {
  /** Reads a thread in the small panel, on the page itself. Its Back comes back here. */
  onOpenThread: (view: PanelView, thread: PanelThread) => void;
}

/**
 * The panel, enlarged over the whole frame: everything on every page. As a mailbox: the list stays on
 * the left, beside it the thread that is open and the page it is about. Feedback also as a board, a
 * column for each status. The rail stays, and its two buttons switch between the views; anything else
 * there puts it away, open thread and all, for when the panel opens again: only its own close button
 * ends it. Mounted while it's closed, for that and for its search, filters and place.
 */
export function Overview({ onOpenThread }: OverviewProps) {
  const {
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
  const [isBoard, setIsBoard] = useState(false);
  const [opened, setOpened] = useState<Partial<Record<PanelView, OpenThread>>>({});
  const open = opened[panelView] ?? null;
  const setOpen = (next: OpenThread | null) => setOpened((prev) => ({ ...prev, [panelView]: next ?? undefined }));
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const frame = useOrbitFrame();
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

  const thread = panelExpanded && open ? open.thread : null;
  const threadEl = useThreadElement(thread);

  // The page of what is open, if the viewer is on another.
  const pageFor = ({ row, thread: next }: OpenThread): string | null => {
    const c = allComments.find((comment) => `f:${comment.id}` === row);
    if (c) return c.pagina && !isOnPage(c, currentRoute, componentsOnPage) ? c.pagina : null;
    if (next.kind !== "annotation") return null;
    const { target } = next.annotation;
    return target !== "global" && !matchRoute(target, currentRoute) ? target : null;
  };
  // Opened again, or the other view: the viewer can have gone to another page since.
  useEffect(() => {
    if (!panelExpanded || !open) return;
    // Deleted meanwhile, there is nothing left to read.
    if (open.row.startsWith("f:") && !allComments.some((c) => `f:${c.id}` === open.row)) return setOpen(null);
    const page = pageFor(open);
    if (page) navigateTo(page);
  }, [panelExpanded, panelView]);

  const close = () => {
    setPanelOpen(false);
    setPanelExpanded(false);
    setOpened({});
    document.querySelector<HTMLElement>(`[data-annotation-button="${panelView}"]`)?.focus();
  };

  const rowOf = (key: string) =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-orbit-row]") ?? [])
      .find((el) => el.dataset.orbitRow === key)
      ?.querySelector<HTMLElement>("button");

  // To the board, or to the list where a narrow window has no room for both.
  const leaveThread = () => {
    const row = open?.row;
    setOpen(null);
    requestAnimationFrame(() => ((row && rowOf(row)) || closeRef.current)?.focus());
  };

  // Where Back shows, the list went: so did what had the focus.
  const isBackShown = () => !!backRef.current?.getClientRects().length;
  useEffect(() => {
    if (!thread) return;
    // From the board, or from another thread: its row can be out of view.
    if (open) rowOf(open.row)?.closest("[data-orbit-row]")?.scrollIntoView({ block: "nearest" });
    if (isBackShown()) backRef.current?.focus();
  }, [thread]);

  useEffect(() => {
    if (!panelExpanded) return;
    // Back from the page: on the row of what was read there.
    ((open && rowOf(open.row)) || closeRef.current)?.focus({ preventScroll: true });
    // Without a frame the page can't be made inert: tabbed into, it has to be in sight.
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (el && el !== document.body && !el.closest(`.orbit-root, [${ORBIT_UI_ATTR}], [data-sonner-toaster]`)) {
        setPanelOpen(false);
      }
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, [panelExpanded, setPanelOpen]);

  useEffect(() => {
    if (!panelExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      if (thread && isBackShown()) leaveThread();
      else close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const query = search[panelView].trim().toLowerCase();
  const has = (...texts: (string | undefined)[]) => !query || texts.some((t) => t?.toLowerCase().includes(query));

  const annotationGroups = useMemo(
    () => (panelExpanded ? annotationsByPage(allAnnotations) : []),
    [panelExpanded, allAnnotations]
  );

  if (!panelExpanded) return null;

  const feedback = panelView === "feedback";
  // As in a mailbox: the arrows go from row to row.
  const walk = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-orbit-row] button"));
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const next = rows[at + (e.key === "ArrowDown" ? 1 : -1)];
    if (at < 0 || !next) return;
    e.preventDefault();
    next.focus();
  };
  const row = (key: string, child: React.ReactElement) =>
    React.createElement("div", { key, "data-orbit-row": key }, child);

  const show = (next: OpenThread) => {
    const page = pageFor(next);
    setOpen(next);
    if (page) navigateTo(page);
  };
  const openComment = (c: Comment) => {
    // With replies on, feedback on an annotation is a reply to it: its thread is the annotation's.
    const annotation = commentsConfig?.replies && allAnnotations.find((a) => a.id === c.annotationId);
    show({
      row: `f:${c.id}`,
      thread: annotation ? { kind: "annotation", annotation } : panelThreadOf(c, threadIdOf(c)),
    });
  };

  const feedbackRow = (c: Comment, withPage = false) =>
    row(
      `f:${c.id}`,
      React.createElement(FeedbackRow, {
        comment: c,
        replies: replies.get(c.id),
        hidePage: !withPage,
        isActive: open?.row === `f:${c.id}`,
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

  const empty = (text: string, isError?: boolean) =>
    React.createElement(
      "p",
      { className: cx("orbit-empty", isError && "orbit-empty--error"), role: isError ? "alert" : "status" },
      text
    );

  // ── Annotations ──
  const typeOf = (a: Annotation): AnnotationType => a.type ?? "documentation";
  const annotationSections = () => {
    const groups = annotationGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((a) => (types.size === 0 || types.has(typeOf(a))) && has(a.title, a.body, a.author)),
      }))
      .filter((g) => g.items.length > 0);
    if (!groups.length) return empty(labels.noResults);
    return groups.map((g) =>
      group(
        g.page,
        g.items.length,
        g.items.map((annotation) => {
          const own = allComments.filter((c) => c.annotationId === annotation.id);
          return row(
            `a:${annotation.id}`,
            React.createElement(AnnotationCard, {
              annotation,
              isActive: open?.row === `a:${annotation.id}`,
              isHovered: false,
              hidePage: true,
              feedback: own.length
                ? fill(labels.overviewFeedback, { count: own.length, open: own.filter((c) => isOpen(c.status)).length })
                : undefined,
              onSelect: () => show({ row: `a:${annotation.id}`, thread: { kind: "annotation", annotation } }),
            })
          );
        })
      )
    );
  };

  // ── Feedback ──
  const count = (status: CommentStatus) => allComments.filter((c) => statusOf(c) === status).length;
  const done = allComments.filter((c) => !isOpen(c.status)).length;
  const found = allComments.filter((c) => has(c.comment, c.auteur, c.label, c.component));
  const feedbackSections = () => {
    const shown = found.filter((c) => statuses.size === 0 || statuses.has(statusOf(c)));
    if (shown.length) return feedbackByPage(shown).map((g) => group(g.page, g.items.length, g.items.map((c) => feedbackRow(c))));
    if (allComments.length) return empty(labels.noResults);
    if (commentsLoading) return empty(labels.feedbackLoading);
    return commentsError ? empty(labels.feedbackError, true) : empty(labels.feedbackEmpty);
  };
  const board = () =>
    React.createElement(
      "div",
      { className: "orbit-board" },
      ...COLUMNS.filter((s) => !RARE.includes(s) || count(s) > 0).map((s) => {
        const items = found.filter((c) => statusOf(c) === s);
        const id = `${searchId}-${STATUS_SLUGS[s]}`;
        return React.createElement(
          "section",
          { key: s, className: "orbit-board__column", "aria-labelledby": id, "data-orbit-status": STATUS_SLUGS[s] },
          React.createElement(
            "h2",
            { id, className: "orbit-board__title" },
            React.createElement("span", { className: "orbit-row__icon" }, React.createElement(StatusIcon, { status: s, size: 16 })),
            labels.status[s],
            React.createElement("span", { className: "orbit-tab__count" }, items.length)
          ),
          React.createElement(
            "div",
            { className: "orbit-board__cards" },
            items.length ? items.map((c) => feedbackRow(c, true)) : empty(query ? labels.noResults : labels.overviewNone)
          )
        );
      })
    );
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

  const layoutButton = (asBoard: boolean, text: string) =>
    React.createElement(
      "button",
      {
        type: "button",
        className: cx("orbit-tab", isBoard === asBoard && "orbit-tab--active"),
        "aria-pressed": isBoard === asBoard,
        onClick: () => {
          setIsBoard(asBoard);
          if (asBoard) setOpen(null);
        },
      },
      text
    );

  const searchField = React.createElement(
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
  );

  // A card of the board opens the same split view, the list beside it: Back is then the board.
  const showsBoard = feedback && isBoard && !thread;
  const viewName = feedback ? labels.viewFeedback : labels.viewAnnotations;
  const split = () =>
    React.createElement(
      "div",
      {
        className: cx(
          "orbit-split",
          thread && "orbit-split--open",
          feedback && isBoard && "orbit-split--from-board",
          !frame && "orbit-split--bare"
        ),
      },
      React.createElement(
        "div",
        { className: "orbit-split__list" },
        searchField,
        React.createElement("div", { className: "orbit-filters" }, ...filters),
        React.createElement(
          "div",
          // Another view is another list: its own place, from its own element.
          { key: panelView, ref: scroll.ref, onScroll: scroll.onScroll, onKeyDown: walk, className: "orbit-overview__scroll" },
          progress,
          feedback ? feedbackSections() : annotationSections()
        )
      ),
      React.createElement(
        "div",
        {
          className: "orbit-split__thread",
          role: "region",
          "aria-label": thread
            ? thread.kind === "annotation"
              ? thread.annotation.title
              : thread.label || thread.component || viewName
            : viewName,
        },
        thread &&
          React.createElement(
            "button",
            {
              type: "button",
              className: "orbit-icon-button orbit-split__open",
              title: labels.previewOpen,
              "aria-label": labels.previewOpen,
              onClick: () => onOpenThread(panelView, thread),
            },
            React.createElement(ExternalLinkIcon, { size: 16 })
          ),
        thread
          ? React.createElement(ThreadPage, {
              key: thread.kind === "annotation" ? `a:${thread.annotation.id}` : `f:${thread.id}`,
              thread,
              beside: true,
              backLabel: feedback && isBoard ? labels.overviewBoard : viewName,
              backRef,
              onBack: leaveThread,
              onClose: leaveThread,
              onGone: () => {
                if (ref.current?.contains(document.activeElement)) leaveThread();
                else setOpen(null);
              },
              onOpenInstance: openComment,
            })
          : React.createElement("p", { className: "orbit-empty orbit-split__pick" }, labels.overviewPick)
      ),
      frame && thread && React.createElement(PagePreview, { frame, el: threadEl })
    );

  return React.createElement(
    "div",
    {
      ref,
      className: cx("orbit-root orbit-overview", showsBoard && "orbit-overview--board"),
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
        { className: "orbit-pills" },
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
      feedback &&
        React.createElement(
          "div",
          { className: "orbit-pills", role: "group", "aria-label": labels.overviewLayout },
          layoutButton(false, labels.overviewList),
          layoutButton(true, labels.overviewBoard)
        ),
      React.createElement("span", { className: "orbit-overview__space" }),
      React.createElement(
        "button",
        {
          type: "button",
          className: "orbit-icon-button orbit-overview__link",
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
          ref: closeRef,
          type: "button",
          className: "orbit-icon-button",
          "aria-label": labels.close,
          onClick: close,
        },
        React.createElement(XIcon, { size: 16 })
      )
    ),
    showsBoard
      ? React.createElement(React.Fragment, null, React.createElement("div", { className: "orbit-overview__bar-row" }, progress, searchField), board())
      : split()
  );
}
