import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAnnotations } from "../context/use-annotations";
import { useChangelog } from "../context/changes-context";
import type { OverviewBar } from "../context/overview-bar-context";
import { ORBIT_UI_ATTR } from "../constants";
import { cx } from "../utils/cx";
import { isOnPage } from "../utils/route-matching";
import { stageMs } from "../utils/stage";
import { isOpen } from "../utils/threads";
import { useStableId } from "../utils/use-stable-id";
import { ClockRewindIcon, FileTextIcon, MessageChatSquareIcon, MessagePlusSquareIcon, SettingsIcon, SlidersIcon, UserIcon, XIcon } from "../icons";
import { fill } from "../labels";
import { avatarColor, initials } from "../utils/format";
import { INSPECTOR_TOGGLE_ATTR } from "./inspector";
import { ChangesPane } from "./changes-pane";
import { VariantsPane, createVariantsMemory } from "./variants-pane";
import { ProfilePane } from "./profile-pane";
import { OrbitTour } from "./orbit-tour";
import { isChanged, variantsHere } from "../utils/variants";
import { tourSteps } from "../utils/tour";
import type { OrbitVariant, PanelView, TourStepId } from "../types";

// The step that points at each button of the rail, and the buttons the viewer may press then.
const TOUR_TARGET: Record<string, TourStepId> = {
  variants: "variants",
  changes: "changes",
  inspector: "feedback",
  // Two buttons, one step.
  annotations: "panel",
  comments: "panel",
  profile: "profile",
};
const TOUR_PRESSABLE: TourStepId[] = ["feedback", "panel", "changes"];

/** Where each button is, from the left of the window. */
function placesOf(rail: HTMLElement | null): Map<string, number> {
  return new Map(
    Array.from(rail?.querySelectorAll<HTMLElement>("[data-orbit-place]") ?? []).map((el) => [
      el.dataset.orbitPlace!,
      el.getBoundingClientRect().left,
    ])
  );
}

/** From where each was to where it is now, along with the bar. What wasn't there fades in. */
function glide(rail: HTMLElement, from: Map<string, number>) {
  const duration = stageMs();
  if (!duration) return;
  const easing = getComputedStyle(rail).getPropertyValue("--orbit-ease-stage").trim() || "ease-out";
  for (const el of Array.from(rail.querySelectorAll<HTMLElement>("[data-orbit-place]"))) {
    const was = from.get(el.dataset.orbitPlace!);
    if (was === undefined) {
      el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: duration / 2, delay: duration / 4, fill: "backwards" });
      continue;
    }
    const x = was - el.getBoundingClientRect().left;
    if (x) el.animate?.([{ transform: `translateX(${x}px)` }, { transform: "none" }], { duration, easing });
  }
}

interface OrbitRailProps {
  variants?: OrbitVariant[];
  /** The project's newest, on the button of its changes. */
  version?: string;
  /** Laid over the foot of the window, for a shell without a frame. */
  overlay: boolean;
  /** The places in it for the overview's own controls, while it is the top bar. */
  onBar: (bar: OverviewBar | null) => void;
}

/**
 * The rail: Orbit's controls in a bar under the project, in Radial's tertiary buttons. On the left
 * the project's variants and what changed, with the version, when it has any; on the right the inspector and the panel, under the
 * corner the panel opens in, and at the end the viewer's profile. A toolbar: one stop for Tab, the arrow keys move between its buttons.
 */
// Long enough for a screen reader to see the live region empty.
const SPOKEN_DELAY_MS = 150;

export function OrbitRail({ variants, version: newest, overlay, onBar }: OrbitRailProps) {
  const {
    labels,
    panelOpen,
    panelView,
    setPanelOpen,
    inspectorActive,
    setInspectorActive,
    commentsConfig,
    project,
    allComments,
    unseenReplyIds,
    allAnnotations,
    currentAnnotations,
    currentRoute,
    componentsOnPage,
    language,
    viewer,
    setActiveAnnotationId,
    settings,
    tourStep,
    startTour,
    abandonTour,
    threadVariantsApplied,
    panelExpanded,
    setPanelExpanded,
  } = useAnnotations();

  const [variantsOpen, setVariantsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  // Closed, a pane is gone; the rail keeps where it was, so it opens there again. Until a reload.
  const [variantsMemory] = useState(createVariantsMemory);
  const [spoken, setSpoken] = useState("");
  const [focusIndex, setFocusIndex] = useState(0);
  const railRef = useRef<HTMLDivElement>(null);
  const touring = tourStep !== null;
  // The overview turns it into the bar at the top. What stays in it glides to its new place: read here,
  // as the last moment it is still in the old one, also halfway.
  const lastRef = useRef({ isTop: false, places: null as Map<string, number> | null });
  if (lastRef.current.isTop !== panelExpanded && !lastRef.current.places) lastRef.current.places = placesOf(railRef.current);
  useLayoutEffect(() => {
    const { isTop, places } = lastRef.current;
    lastRef.current = { isTop: panelExpanded, places: null };
    const rail = railRef.current;
    if (!rail || !places || isTop === panelExpanded) return;
    const slot = (name: string) => rail.querySelector<HTMLElement>(`[data-orbit-slot="${name}"]`)!;
    onBar(panelExpanded ? { back: slot("back"), search: slot("search"), tools: slot("tools") } : null);
    // What these open belongs to the page.
    setVariantsOpen(false);
    setChangesOpen(false);
    setProfileOpen(false);
    glide(rail, places);
  }, [panelExpanded, onBar]);
  useLayoutEffect(() => () => onBar(null), [onBar]);
  const paneId = useStableId("orbit-variants");
  const profileId = useStableId("orbit-profile");
  const changesId = useStableId("orbit-changes");

  const changes = useChangelog();
  const hasChanges = !!changes;
  const unreadCount = changes?.unreadCount ?? 0;
  const version = hasChanges ? `v${newest}` : "";

  // Passing `variants` is the opt-in: the button stays in its place on every page, also where
  // there is nothing to switch.
  const hasVariants = variants !== undefined;
  const here = variants ? variantsHere(variants, currentRoute) : [];
  // Off their defaults here: the prototype is not in the state it starts in.
  const changed = here.filter(isChanged).length;
  // A project that writes no annotations uses Orbit for its feedback: no button for an empty list.
  const hasAnnotations = !commentsConfig || allAnnotations.length > 0;
  // The toolbar's one tab stop, kept on a button that is there: the list shrinks when the
  // variants or the comments go.
  const buttonCount = (hasVariants && !panelExpanded ? 1 : 0) + (hasChanges ? 1 : 0) + (commentsConfig ? 1 : 0) + (commentsConfig && !panelExpanded ? 1 : 0) + (hasAnnotations ? 1 : 0) + 1;
  const tabStop = Math.min(focusIndex, buttonCount - 1);

  // What is open on this page.
  const openFeedback = allComments.filter(
    (c) => isOpen(c.status) && isOnPage(c, currentRoute, componentsOnPage)
  ).length;

  // The tour starts by itself once for each viewer. The viewer is loaded by now: the shell only
  // renders the rail after mounting. Before the paint, so its black comes before the page does.
  // Only the rail can end a tour, so it goes with the rail. The same effect: StrictMode's simulated
  // unmount is followed by the start again, and the tour survives it.
  useLayoutEffect(() => {
    if (!viewer.tourSeen && settings.tour) startTour();
    return abandonTour;
  }, []);

  // The stage is the tour's, and it ends where it left off: on the profile.
  const wasTouring = useRef(false);
  useEffect(() => {
    if (touring) {
      setVariantsOpen(false);
      setProfileOpen(false);
      // Its step opens it, as the panel's does the panel.
      setChangesOpen(tourStep === "changes");
    } else if (wasTouring.current) {
      setChangesOpen(false);
      railRef.current?.querySelector<HTMLElement>("[data-orbit-profile-toggle]")?.focus();
    }
    wasTouring.current = touring;
  }, [touring, tourStep]);

  // The page changed without the viewer touching a variant, and a screen reader doesn't see it.
  // Emptied first: the same sentence twice is no change to a live region. One sentence for all of a
  // thread's variants, and only for what happened since this rail is here.
  const appliedAtMount = useRef(threadVariantsApplied);
  useEffect(() => {
    if (threadVariantsApplied === appliedAtMount.current) return;
    setSpoken("");
    const timer = window.setTimeout(() => setSpoken(labels.variantsAppliedSpoken), SPOKEN_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [threadVariantsApplied]);

  const closeVariants = useCallback((returnFocus: boolean) => {
    setVariantsOpen(false);
    if (returnFocus) railRef.current?.querySelector<HTMLElement>("[data-orbit-variants-toggle]")?.focus();
  }, []);

  // Gone with its button, so it doesn't come back open with it.
  useEffect(() => {
    if (!hasChanges) setChangesOpen(false);
  }, [hasChanges]);

  const closeChanges = useCallback((returnFocus: boolean) => {
    setChangesOpen(false);
    if (returnFocus) railRef.current?.querySelector<HTMLElement>("[data-orbit-changes-toggle]")?.focus();
  }, []);

  const closeProfile = useCallback((returnFocus: boolean) => {
    setProfileOpen(false);
    if (returnFocus) railRef.current?.querySelector<HTMLElement>("[data-orbit-profile-toggle]")?.focus();
  }, []);

  // Out of sight on a phone, where the icons do; still the button's name.
  const word = (text: string) => React.createElement("span", { className: "orbit-rail__label" }, text);

  const buttons: React.ReactElement[] = [];
  const item = (
    key: string,
    isOn: boolean,
    extra: Record<string, unknown>,
    icon: React.ReactNode,
    label: React.ReactNode,
    badge?: number,
    dot?: boolean
  ) => {
    const index = buttons.length;
    const pointedAt = tourStep !== null && TOUR_TARGET[key] === tourStep;
    const pressable = pointedAt && TOUR_PRESSABLE.includes(tourStep);
    buttons.push(
      React.createElement(
        "button",
        {
          key,
          "data-orbit-place": key,
          type: "button",
          // In the tour the one button that works is the tab stop: the others are disabled.
          tabIndex: (touring ? pressable : index === tabStop) ? 0 : -1,
          onFocus: () => setFocusIndex(index),
          ...extra,
          disabled: touring && !pressable,
          className: cx(
            "orbit-rail__item",
            // What the tour points at looks as it does when it's on, in the live rail.
            (isOn || pointedAt) && "orbit-rail__item--on",
            extra.className as string | undefined
          ),
        },
        icon,
        label,
        badge ? React.createElement("span", { className: "orbit-rail__count", "aria-hidden": true }, badge) : null,
        dot ? React.createElement("span", { className: "orbit-rail__dot", "aria-hidden": true }) : null
      )
    );
    return buttons[index];
  };

  const variantsButton = hasVariants && !panelExpanded
    ? item(
        "variants",
        variantsOpen,
        {
          "data-orbit-variants-toggle": "",
          title: labels.variants,
          "aria-expanded": variantsOpen,
          "aria-controls": variantsOpen ? paneId : undefined,
          "aria-label": changed > 0 ? `${labels.variants}, ${changed} ${labels.variantsChanged}` : undefined,
          onClick: () => {
            // The two open in the same place.
            setChangesOpen(false);
            setVariantsOpen((open) => !open);
          },
        },
        React.createElement(SlidersIcon, { size: 16 }),
        word(labels.variants),
        undefined,
        changed > 0
      )
    : null;

  const changesButton = () => hasChanges
    ? item(
        "changes",
        changesOpen || (panelExpanded && panelView === "changes"),
        {
          "data-orbit-changes-toggle": "",
          className: panelExpanded ? "orbit-rail__item--panel" : undefined,
          title: labels.changes,
          "aria-expanded": panelExpanded ? undefined : changesOpen,
          "aria-pressed": panelExpanded ? panelView === "changes" : undefined,
          "aria-controls": changesOpen ? changesId : undefined,
          "aria-label":
            unreadCount > 0 ? fill(labels.changesUnread, { name: `${labels.changes} ${version}`, count: unreadCount }) : undefined,
          onClick: () => {
            // At the top it is one of the views.
            if (panelExpanded) return setPanelOpen(true, "changes");
            setVariantsOpen(false);
            setProfileOpen(false);
            setChangesOpen((open) => !open);
          },
        },
        React.createElement(ClockRewindIcon, { size: 16 }),
        React.createElement(
          React.Fragment,
          null,
          word(labels.changes),
          // The space is for the button's name; the gap between them is the button's.
          !panelExpanded && " ",
          !panelExpanded && React.createElement("span", { className: "orbit-rail__version" }, version)
        ),
        unreadCount
      )
    : null;

  // Made in the order they are in, which the arrow keys follow.
  const changesFirst = panelExpanded ? null : changesButton();

  // Feedback is placed on the page: at the top there is none to place it on.
  const inspectorButton = commentsConfig && !panelExpanded
    ? item(
        "inspector",
        inspectorActive,
        {
          [INSPECTOR_TOGGLE_ATTR]: "",
          className: "orbit-rail__item--inspector",
          "aria-pressed": inspectorActive,
          title: settings.keyboardShortcut
            ? inspectorActive ? labels.inspectorStop : labels.placeFeedbackShortcut
            : undefined,
          "aria-keyshortcuts": settings.keyboardShortcut ? "C" : undefined,
          onClick: () => setInspectorActive(!inspectorActive),
        },
        React.createElement(MessagePlusSquareIcon, { size: 16 }),
        React.createElement(
          React.Fragment,
          null,
          word(labels.placeFeedback),
          // While picking, a × opens up at the end: the same button ends the mode. Always
          // rendered, so it can grow in and out rather than appear.
          React.createElement(
            "span",
            { className: "orbit-rail__close", "aria-hidden": true },
            React.createElement("span", null, React.createElement(XIcon, { size: 14 }))
          )
        )
      )
    : null;

  // The two lists, each a panel of its own in the same place: opening one closes the other.
  const panelItem = (key: string, view: PanelView, label: string, icon: React.ReactNode, count: number, unseen?: boolean) => {
    const isOn = panelOpen && panelView === view;
    return item(
      key,
      isOn,
      {
        // Where the panel gives the focus back when it closes.
        "data-annotation-button": view,
        className: "orbit-rail__item--panel",
        // In a narrow window the button is an icon and a count.
        title: label,
        "aria-expanded": panelExpanded ? undefined : isOn,
        "aria-pressed": panelExpanded ? isOn : undefined,
        "aria-label": [label, panelExpanded ? String(count) : count > 0 && fill(labels.onThisPage, { count }), unseen && labels.markerUnseen]
          .filter(Boolean)
          .join(", "),
        // At the top they are the two views: one of them is always there.
        onClick: () => setPanelOpen(panelExpanded || !isOn, view),
      },
      // The dot sits on the icon: beside the count it would read as part of it.
      React.createElement(
        "span",
        { className: "orbit-rail__icon" },
        icon,
        unseen && React.createElement("span", { className: "orbit-rail__dot orbit-rail__dot--icon", "aria-hidden": true })
      ),
      word(label),
      count
    );
  };
  const annotationsButton = hasAnnotations
    ? panelItem(
        "annotations",
        "annotations",
        commentsConfig ? labels.viewAnnotations : labels.panelTitleAnnotations,
        React.createElement(FileTextIcon, { size: 16 }),
        (panelExpanded ? allAnnotations : currentAnnotations).length
      )
    : null;
  const commentsButton = commentsConfig
    ? panelItem(
        "comments",
        "feedback",
        labels.viewFeedback,
        React.createElement(MessageChatSquareIcon, { size: 16 }),
        panelExpanded ? allComments.length : openFeedback,
        // On any page: the list says which.
        !!commentsConfig.replies && unseenReplyIds.size > 0
      )
    : null;

  const changesLast = panelExpanded ? changesButton() : null;

  // The viewer as a monogram once they have a name, the profile icon until then. The name is for
  // feedback: without it there is no one to show, only settings.
  const name = commentsConfig ? viewer.name.trim() : "";
  const profileButton = item(
    "profile",
    profileOpen,
    {
      className: "orbit-rail__item--avatar",
      "data-orbit-profile-toggle": "",
      "aria-expanded": profileOpen,
      "aria-controls": profileOpen ? profileId : undefined,
      "aria-label": name ? fill(labels.profileNamed, { name }) : commentsConfig ? labels.profile : labels.settings,
      onClick: () => {
        if (profileOpen) return setProfileOpen(false);
        // The profile has the stage to itself: the panel, a popover, the inspector and the
        // variants all close. The pins stay: whether they show is the viewer's own setting.
        if (!panelExpanded) setPanelOpen(false);
        setInspectorActive(false);
        setActiveAnnotationId(null);
        setVariantsOpen(false);
        setChangesOpen(false);
        setProfileOpen(true);
      },
    },
    name
      ? React.createElement(
          "span",
          { className: "orbit-rail__monogram", "data-orbit-avatar": avatarColor(name), "aria-hidden": true },
          initials(name)
        )
      : React.createElement(commentsConfig ? UserIcon : SettingsIcon, { size: 16 }),
    null
  );

  // ARIA's toolbar pattern: the arrow keys, Home and End move between the buttons.
  const onKeyDown = (e: KeyboardEvent) => {
    const list = Array.from(railRef.current?.querySelectorAll<HTMLElement>(".orbit-rail__item") ?? []);
    const at = list.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const last = list.length - 1;
    const to =
      e.key === "ArrowRight" ? (at >= last ? 0 : at + 1)
        : e.key === "ArrowLeft" ? (at <= 0 ? last : at - 1)
          : e.key === "Home" ? 0
            : e.key === "End" ? last
              : -1;
    if (to < 0) return;
    e.preventDefault();
    list[to].focus();
  };
  // Native: the overview's own buttons are in the bar through a portal, and React would hand their keys
  // to the overview.
  useEffect(() => {
    const rail = railRef.current;
    rail?.addEventListener("keydown", onKeyDown);
    return () => rail?.removeEventListener("keydown", onKeyDown);
  }, []);

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "div",
      {
        ref: railRef,
        role: "toolbar",
        "aria-label": labels.rail,
        lang: language,
        "aria-orientation": "horizontal",
        [ORBIT_UI_ATTR]: "",
        className: cx("orbit-root", "orbit-rail", hasChanges && "orbit-rail--changes", overlay && "orbit-rail--overlay", panelExpanded && "orbit-rail--top", hasChanges && hasAnnotations && !!commentsConfig && "orbit-rail--three"),
      },
      React.createElement(
        "div",
        { className: "orbit-rail__group" },
        panelExpanded && React.createElement("span", { "data-orbit-slot": "back" }),
        variantsButton,
        changesFirst,
        panelExpanded && annotationsButton,
        panelExpanded && commentsButton,
        changesLast
      ),
      panelExpanded && React.createElement("span", { "data-orbit-slot": "search" }),
      React.createElement(
        "div",
        { className: "orbit-rail__group" },
        panelExpanded && React.createElement("span", { "data-orbit-slot": "tools" }),
        inspectorButton,
        !panelExpanded && annotationsButton,
        !panelExpanded && commentsButton,
        profileButton
      ),
      React.createElement("p", { className: "orbit-sr-only", role: "status" }, spoken)
    ),
    hasVariants && variantsOpen
      ? React.createElement(VariantsPane, {
          id: paneId,
          variants: variants!,
          onClose: closeVariants,
          onAnnounce: setSpoken,
          memory: variantsMemory,
        })
      : null,
    changes && changesOpen
      ? React.createElement(ChangesPane, {
          id: changesId,
          releases: changes.releases,
          unreadVersions: changes.unreadVersions,
          onRead: changes.markRead,
          onClose: closeChanges,
          onEnlarge: () => {
            setPanelOpen(true, "changes");
            setPanelExpanded(true);
          },
          memory: changes.memory,
        })
      : null,
    profileOpen
      ? React.createElement(ProfilePane, { id: profileId, onClose: closeProfile, onAnnounce: setSpoken })
      : null,
    touring
      ? React.createElement(OrbitTour, {
          steps: tourSteps({ hasVariants, hasChanges, hasComments: !!commentsConfig }),
          changesOpen,
          onAnnounce: setSpoken,
        })
      : null
  );
}
