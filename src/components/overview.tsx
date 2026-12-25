import React, { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnnotations } from "../context/use-annotations";
import { useOrbitFrame } from "../context/frame-context";
import { useChangelog } from "../context/changes-context";
import { useOverviewBar } from "../context/overview-bar-context";
import { useThreadElement } from "../hooks/use-thread-element";
import { useRememberedScroll, scrollFor, type ScrollMemory } from "../hooks/use-remembered-scroll";
import { useRowReplies } from "../hooks/use-row-replies";
import { TYPE_ICONS, ORBIT_UI_ATTR } from "../constants";
import { BoardIcon, CheckIcon, ChevronLeftIcon, ExternalLinkIcon, LinkIcon, ListIcon, SearchIcon, XIcon } from "../icons";
import { fill } from "../labels";
import { STATUS_SLUGS } from "../styles/tokens";
import { cx } from "../utils/cx";
import { annotationsByPage, clearOverviewParam, feedbackByPage, overviewLink, pageName, peekOverviewLink, takeOverviewLink } from "../utils/overview";
import { findsAnnotation, findsComment, findsRelease } from "../utils/search";
import { isOnPage, matchRoute, navigateTo } from "../utils/route-matching";
import { afterCapture } from "../utils/screenshot";
import { isOpen } from "../utils/threads";
import { useStableId } from "../utils/use-stable-id";
import { AnnotationCard } from "./annotation-card";
import { FeedbackRow } from "./feedback-row";
import { ReleaseCard, ReleasePage } from "./release-view";
import { StatusIcon } from "./status-pill";
import { PagePreview } from "./page-preview";
import { ThreadPage, panelThreadOf, type PanelThread } from "./thread-page";
import type { Annotation, AnnotationType, Comment, CommentStatus, PanelView } from "../types";

const COPIED_MS = 2000;
const NO_SEARCHES: Record<PanelView, string> = { annotations: "", feedback: "", changes: "" };
// Done first, as progress reads.
const PROGRESS: CommentStatus[] = ["Opgelost", "Afgewezen", "In review", "In behandeling", "Open"];
const COLUMNS: CommentStatus[] = ["Open", "In behandeling", "In review", "Opgelost", "Afgewezen"];
const TYPES = Object.keys(TYPE_ICONS) as AnnotationType[];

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
 * The panel, enlarged: everything on every page, on a stage of its own. The rail goes up to be its top
 * bar and takes the prototype out over the top; the overview comes along under it. The bar has the way
 * back, the two views, a search in the one you are on and how they are laid out: as a mailbox, the list beside
 * the thread that is open and the page it is about, or as a board, a column for each status or type.
 * Anything else that needs the page puts it away, open thread and all, for when the panel opens again:
 * only the way back ends it. Mounted while it's closed, for that and for its filters and place.
 */
export function Overview({ onOpenThread }: OverviewProps) {
  const {
    panelExpanded,
    pageCovered,
    setPanelExpanded,
    setOverviewMounted,
    panelOpen,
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
    firstIdOf,
    labels,
    language,
    settings,
    viewer,
    tourStep,
  } = useAnnotations();

  const [types, setTypes] = useState<ReadonlySet<AnnotationType>>(new Set());
  const [statuses, setStatuses] = useState<ReadonlySet<CommentStatus>>(new Set());
  const [isBoard, setIsBoard] = useState(false);
  const [opened, setOpened] = useState<Partial<Record<PanelView, OpenThread>>>({});
  const open = opened[panelView] ?? null;
  // Where the open thread is, until the viewer is taken there: that waits for a screenshot under way,
  // and by then something else can be open, or nothing.
  const wantedRef = useRef<string | null>(null);
  const goTo = (page: string | null) => {
    wantedRef.current = page;
    if (!page) return;
    afterCapture(() => {
      if (wantedRef.current !== page) return;
      wantedRef.current = null;
      navigateTo(page);
    });
  };
  const setOpen = (next: OpenThread | null) => {
    goTo(null);
    setOpened((prev) => ({ ...prev, [panelView]: next ?? undefined }));
  };
  // The version that is read. In the memory it shares with the pane, so that enlarges on the same one.
  const changes = useChangelog();
  const isChanges = panelView === "changes";
  const [, redraw] = useReducer((x: number) => x + 1, 0);
  const release = (panelExpanded && isChanges && changes?.releases.find((r) => r.version === changes.memory.version)) || null;
  const readRelease = (version: string | null) => {
    if (!changes) return;
    changes.memory.version = version;
    changes.memory.page.top = 0;
    if (version) changes.markRead(version);
    redraw();
  };
  const [copied, setCopied] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const bar = useOverviewBar();
  // Each view has its own: switching doesn't take a search along, and it is there on the way back.
  const [searches, setSearches] = useState(NO_SEARCHES);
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
    return () => {
      wantedRef.current = null;
      setOverviewMounted(false);
    };
  }, [setOverviewMounted]);

  // From a link. On a first visit the tour goes first.
  const isTourFirst = tourStep !== null || (settings.tour && !viewer.tourSeen);
  useEffect(() => {
    if (isTourFirst) return;
    // A changelog can load after mount, or never come: until the viewer opens something, the link waits.
    if (peekOverviewLink() === "changes" && !changes && !panelOpen) return;
    const view = takeOverviewLink();
    if (!view || panelOpen) return;
    setPanelOpen(true, view);
    setPanelExpanded(true);
  }, [isTourFirst, !changes, panelOpen, setPanelOpen, setPanelExpanded]);

  // A project can show its changelog in one state and not in the next.
  useEffect(() => {
    if (panelOpen && isChanges && !changes) setPanelOpen(true, allAnnotations.length || !commentsConfig ? "annotations" : "feedback");
  }, [panelOpen, isChanges, !changes]);

  const thread = panelExpanded && open ? open.thread : null;
  const threadEl = useThreadElement(thread);

  // By the id it began with: it can be opened while it is still being sent.
  const feedbackKey = (c: Comment) => `f:${firstIdOf(c.id)}`;

  // The page of what is open, if the viewer is on another.
  const pageFor = ({ row, thread: next }: OpenThread): string | null => {
    const c = allComments.find((comment) => feedbackKey(comment) === row);
    if (c) return c.pagina && !isOnPage(c, currentRoute, componentsOnPage) ? c.pagina : null;
    if (next.kind !== "annotation") return null;
    const { target } = next.annotation;
    return target !== "global" && !matchRoute(target, currentRoute) ? target : null;
  };
  // Opened again, or the other view: the viewer can have gone to another page since.
  useEffect(() => {
    if (!panelExpanded || !open) return goTo(null);
    // Deleted meanwhile, there is nothing left to read.
    if (open.row.startsWith("f:") && !allComments.some((c) => feedbackKey(c) === open.row)) return setOpen(null);
    goTo(pageFor(open));
  }, [panelExpanded, panelView]);

  const close = () => {
    setPanelOpen(false);
    setPanelExpanded(false);
    setOpened({});
    setSearches(NO_SEARCHES);
    if (isChanges && changes) changes.memory.version = null;
    // At the foot again the button is another one.
    requestAnimationFrame(() => document
        .querySelector<HTMLElement>(isChanges ? "[data-orbit-changes-toggle]" : `[data-annotation-button="${panelView}"]`)
        ?.focus()
    );
  };

  const rowOf = (key: string) =>
    Array.from(ref.current?.querySelectorAll<HTMLElement>("[data-orbit-row]") ?? [])
      .find((el) => el.dataset.orbitRow === key)
      ?.querySelector<HTMLElement>("button");

  // To the board, or to the list where a narrow window has no room for both.
  const leaveThread = () => {
    const row = openRowRef.current;
    if (isChanges) readRelease(null);
    else setOpen(null);
    requestAnimationFrame(() => ((row && rowOf(row)) || closeRef.current)?.focus());
  };

  const isReading = !!(thread || release);
  // Where Back shows, the list went: so did what had the focus.
  const isBackShown = () => !!backRef.current?.getClientRects().length;
  useEffect(() => {
    if (!isReading) return;
    // From the board, or from another thread: its row can be out of view.
    if (openRowRef.current) rowOf(openRowRef.current)?.closest("[data-orbit-row]")?.scrollIntoView({ block: "nearest" });
    if (isBackShown()) backRef.current?.focus();
  }, [thread, release?.version]);

  // Its way back is in the bar, a moment later than itself.
  const isUp = panelExpanded && !!bar;
  const openRowRef = useRef<string | null>(null);
  openRowRef.current = release ? `c:${release.version}` : open?.row ?? null;
  useEffect(() => {
    if (!isUp) return;
    // Back from the page: on the row of what was read there.
    const takeFocus = () => {
      const row = openRowRef.current;
      ((row && rowOf(row)) || closeRef.current)?.focus({ preventScroll: true });
    };
    takeFocus();
    // Without a frame the page can't be made inert: tabbed into, it has to be in sight. A project that
    // focuses its new page by itself didn't ask for that: the focus comes back, once, as it can insist.
    let isTabbing = false;
    let isTaken = false;
    const onInput = (e: Event) => {
      isTabbing = (e as KeyboardEvent).key === "Tab";
      isTaken = false;
    };
    const onFocusIn = (e: FocusEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el || el === document.body || el.closest(`.orbit-root, [${ORBIT_UI_ATTR}], [data-sonner-toaster]`)) return;
      if (isTabbing) return setPanelOpen(false);
      if (isTaken) return;
      isTaken = true;
      takeFocus();
    };
    document.addEventListener("keydown", onInput, true);
    document.addEventListener("pointerdown", onInput, true);
    document.addEventListener("focusin", onFocusIn);
    return () => {
      document.removeEventListener("keydown", onInput, true);
      document.removeEventListener("pointerdown", onInput, true);
      document.removeEventListener("focusin", onFocusIn);
    };
  }, [isUp, setPanelOpen]);

  useEffect(() => {
    if (!panelExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // The profile over it closes first, whichever of the two hears the key first.
      if (document.activeElement?.closest(".orbit-profile, [data-orbit-profile-toggle][aria-expanded=true]")) return;
      e.preventDefault();
      if (isReading && isBackShown()) leaveThread();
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

  const query = searches[panelView].trim();

  const annotationGroups = useMemo(
    () => (panelExpanded ? annotationsByPage(allAnnotations) : []),
    [panelExpanded, allAnnotations]
  );

  // On its way out it stays as it was, out of reach. The preview in it lets go of the page by itself.
  const lastRef = useRef<React.ReactElement<{ className?: string }> | null>(null);
  useEffect(() => {
    if (panelExpanded) ref.current?.removeAttribute("inert");
    else ref.current?.setAttribute("inert", "");
  }, [panelExpanded]);
  if (!panelExpanded) {
    if (!pageCovered) lastRef.current = null;
    const last = lastRef.current;
    // In the same place in the tree as while it's open, so it is the same element.
    return last && React.createElement(
      React.Fragment,
      null,
      React.cloneElement(last, { className: cx(last.props.className, "orbit-overview--out") })
    );
  }

  const feedback = panelView === "feedback";
  const searchLabel = isChanges ? labels.changesSearch : feedback ? labels.searchFeedbackPlaceholder : labels.searchPlaceholder;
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
    goTo(page);
  };
  const openComment = (c: Comment) => {
    // With replies on, feedback on an annotation is a reply to it: its thread is the annotation's.
    const annotation = commentsConfig?.replies && allAnnotations.find((a) => a.id === c.annotationId);
    show({
      row: feedbackKey(c),
      thread: annotation ? { kind: "annotation", annotation } : panelThreadOf(c, threadIdOf(c)),
    });
  };

  const feedbackRow = (c: Comment, withPage = false) =>
    row(
      feedbackKey(c),
      React.createElement(FeedbackRow, {
        comment: c,
        replies: replies.get(c.id),
        hidePage: !withPage,
        isActive: open?.row === feedbackKey(c),
        onSelect: c.annotationId ? () => openComment(c) : undefined,
      })
    );

  const group = (page: string | null, count: number, children: React.ReactNode) =>
    React.createElement(
      "section",
      { key: page ?? "*", className: "orbit-overview__group" },
      React.createElement(
        "h2",
        { className: "orbit-overview__page" },
        pageName(page, labels),
        count > 0 && React.createElement("span", { className: "orbit-tab__count", "aria-hidden": true }, count)
      ),
      children
    );

  const empty = (text: string, isError?: boolean) =>
    React.createElement(
      "p",
      { className: cx("orbit-empty", isError && "orbit-empty--error"), role: isError ? "alert" : "status" },
      text
    );

  // ── Annotations ──
  const typeOf = (a: Annotation): AnnotationType => a.type ?? "documentation";
  const foundAnnotations = allAnnotations.filter((a) => findsAnnotation(query, a, labels));
  const annotationRow = (annotation: Annotation, withPage = false) => {
    const own = allComments.filter((c) => c.annotationId === annotation.id);
    return row(
      `a:${annotation.id}`,
      React.createElement(AnnotationCard, {
        annotation,
        isActive: open?.row === `a:${annotation.id}`,
        isHovered: false,
        hidePage: !withPage,
        feedback: own.length
          ? fill(labels.overviewFeedback, { count: own.length, open: own.filter((c) => isOpen(c.status)).length })
          : undefined,
        onSelect: () => show({ row: `a:${annotation.id}`, thread: { kind: "annotation", annotation } }),
      })
    );
  };
  const annotationSections = () => {
    const groups = annotationGroups
      .map((g) => ({
        ...g,
        items: g.items.filter((a) => (types.size === 0 || types.has(typeOf(a))) && foundAnnotations.includes(a)),
      }))
      .filter((g) => g.items.length > 0);
    if (!groups.length) return empty(labels.noResults);
    return groups.map((g) => group(g.page, g.items.length, g.items.map((a) => annotationRow(a))));
  };

  // ── Feedback ──
  const count = (status: CommentStatus) => allComments.filter((c) => statusOf(c) === status).length;
  const done = allComments.filter((c) => !isOpen(c.status)).length;
  const found = allComments.filter((c) => findsComment(query, c, labels));
  const feedbackSections = () => {
    const shown = found.filter((c) => statuses.size === 0 || statuses.has(statusOf(c)));
    if (shown.length) return feedbackByPage(shown).map((g) => group(g.page, g.items.length, g.items.map((c) => feedbackRow(c))));
    if (allComments.length) return empty(labels.noResults);
    if (commentsLoading) return empty(labels.feedbackLoading);
    return commentsError ? empty(labels.feedbackError, true) : empty(labels.feedbackEmpty);
  };
  const column = (
    key: string,
    attr: Record<string, string>,
    icon: React.ReactNode,
    name: string,
    cards: React.ReactElement[]
  ) => {
    const id = `${searchId}-${key.replace(/\s/g, "-")}`;
    return React.createElement(
      "section",
      { key, className: "orbit-board__column", "aria-labelledby": id, ...attr },
      React.createElement(
        "h2",
        { id, className: "orbit-board__title" },
        React.createElement("span", { className: "orbit-row__icon" }, icon),
        name,
        React.createElement("span", { className: "orbit-tab__count" }, cards.length)
      ),
      React.createElement(
        "div",
        { className: "orbit-board__cards" },
        cards.length ? cards : empty(query ? labels.noResults : labels.overviewNone)
      )
    );
  };
  const typeName = (t: AnnotationType) => (t.charAt(0).toUpperCase() + t.slice(1)).replace("-", " ");
  // Every status is a step, also an empty one. A type is only a kind: one nobody used says nothing.
  const columns = () =>
    feedback
      ? COLUMNS.map((s) =>
          column(
            s,
            { "data-orbit-status": STATUS_SLUGS[s] },
            React.createElement(StatusIcon, { status: s, size: 16 }),
            labels.status[s],
            found.filter((c) => statusOf(c) === s).map((c) => feedbackRow(c, true))
          )
        )
      : TYPES.filter((t) => allAnnotations.some((a) => typeOf(a) === t)).map((t) =>
          column(
            t,
            { "data-orbit-type": t },
            React.createElement(TYPE_ICONS[t], { size: 16 }),
            typeName(t),
            foundAnnotations.filter((a) => typeOf(a) === t).map((a) => annotationRow(a, true))
          )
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
    : TYPES
        .map((t) => ({ t, amount: allAnnotations.filter((a) => typeOf(a) === t).length }))
        .filter(({ t, amount }) => amount > 0 || types.has(t))
        .map(({ t, amount }) =>
          filter(
            t,
            types.has(t),
            { "data-orbit-type": t },
            React.createElement(TYPE_ICONS[t], { size: 12 }),
            typeName(t),
            amount,
            () => setTypes((prev) => toggled(prev, t))
          )
        );

  const layoutButton = (asBoard: boolean, text: string, Icon: typeof ListIcon) =>
    React.createElement(
      "button",
      {
        type: "button",
        className: cx("orbit-tab", isBoard === asBoard && "orbit-tab--active"),
        "aria-pressed": isBoard === asBoard,
        "aria-label": text,
        title: text,
        onClick: () => {
          setIsBoard(asBoard);
          if (asBoard) setOpened({});
        },
      },
      React.createElement(Icon, { size: 16 })
    );

  const controls = bar && [
    createPortal(
      React.createElement(
        "button",
        { ref: closeRef, type: "button", className: "orbit-rail__item orbit-rail__back", title: labels.overviewBack, onClick: close },
        React.createElement(XIcon, { size: 16 }),
        React.createElement("span", { className: "orbit-rail__label" }, labels.overviewBack)
      ),
      bar.back,
      "back"
    ),
    createPortal(
      React.createElement(
        "div",
        { className: "orbit-search", role: "search" },
        React.createElement("label", { className: "orbit-sr-only", htmlFor: searchId }, searchLabel),
        React.createElement("span", { className: "orbit-search__icon" }, React.createElement(SearchIcon, { size: 14 })),
        React.createElement("input", {
          id: searchId,
          className: "orbit-input",
          type: "search",
          placeholder: searchLabel,
          value: searches[panelView],
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => setSearches((s) => ({ ...s, [panelView]: e.target.value })),
        })
      ),
      bar.search,
      "search"
    ),
    createPortal(
      React.createElement(
        React.Fragment,
        null,
        // A version has no status or type to put it in a column by.
        !isChanges && React.createElement(
          "div",
          { className: "orbit-pills", role: "group", "aria-label": labels.overviewLayout },
          layoutButton(false, labels.overviewList, ListIcon),
          layoutButton(true, labels.overviewBoard, BoardIcon)
        ),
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
        React.createElement("span", { className: "orbit-sr-only", role: "status" }, copied ? labels.variantsLinkCopied : "")
      ),
      bar.tools,
      "tools"
    ),
  ];

  // A card of the board opens the same split view, the list beside it: Back is then the board.
  const showsBoard = isBoard && !thread && !isChanges;
  const viewName = feedback ? labels.viewFeedback : labels.viewAnnotations;
  const split = () =>
    React.createElement(
      "div",
      {
        className: cx(
          "orbit-split",
          thread && "orbit-split--open",
          isBoard && "orbit-split--from-board",
          !frame && "orbit-split--bare"
        ),
      },
      React.createElement(
        "div",
        { className: "orbit-split__list" },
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
              backLabel: isBoard ? labels.overviewBoard : viewName,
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

  const releases = changes?.releases.filter((r) => findsRelease(query, r, labels)) ?? [];
  const changesSplit = () =>
    React.createElement(
      "div",
      { className: cx("orbit-split orbit-split--bare", release && "orbit-split--open") },
      React.createElement(
        "div",
        { className: "orbit-split__list" },
        React.createElement(
          "div",
          { key: panelView, ref: scroll.ref, onScroll: scroll.onScroll, onKeyDown: walk, className: "orbit-overview__scroll orbit-overview__scroll--changes" },
          ...releases.map((r) =>
            row(
              `c:${r.version}`,
              React.createElement(ReleaseCard, {
                release: r,
                isNew: !!changes?.unreadVersions.has(r.version),
                isActive: r === release,
                onOpen: () => readRelease(r.version),
              })
            )
          ),
          releases.length === 0 && empty(labels.noResults)
        )
      ),
      React.createElement(
        "div",
        { className: "orbit-split__thread" },
        release &&
          React.createElement(
            "div",
            { className: "orbit-panel__header" },
            React.createElement(
              "button",
              {
                ref: backRef,
                type: "button",
                className: "orbit-back",
                onClick: leaveThread,
                "aria-label": fill(labels.threadBack, { view: labels.changes }),
              },
              React.createElement(ChevronLeftIcon, { size: 16 }),
              labels.changes
            )
          ),
        release && changes
          ? React.createElement(ReleasePage, { key: release.version, release, memory: changes.memory.page })
          : React.createElement("p", { className: "orbit-empty orbit-split__pick" }, labels.overviewPick)
      )
    );

  lastRef.current = React.createElement(
    "div",
    {
      ref,
      className: cx("orbit-root orbit-overview", showsBoard && "orbit-overview--board"),
      // Not modal: the bar over it still works.
      role: "dialog",
      "aria-label": isChanges ? labels.changes : commentsConfig ? labels.panelTitle : labels.panelTitleAnnotations,
      lang: language,
      [ORBIT_UI_ATTR]: "",
    },
    showsBoard
      ? React.createElement(React.Fragment, null, progress, React.createElement("div", { className: "orbit-board" }, ...columns()))
      : isChanges ? changesSplit() : split()
  );
  return React.createElement(React.Fragment, null, lastRef.current, controls);
}
