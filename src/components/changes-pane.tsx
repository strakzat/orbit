import React, { useEffect, useRef, useState } from "react";
import { createChangesMemory, type ChangesMemory } from "../context/changes-context";
import { useAnnotations } from "../context/use-annotations";
import { ORBIT_UI_ATTR } from "../constants";
import { usePaged } from "../hooks/use-paged";
import { useRememberedScroll } from "../hooks/use-remembered-scroll";
import { ChevronLeftIcon, MaximizeIcon, XIcon } from "../icons";
import { fill } from "../labels";
import { changeCount } from "../utils/changelog";
import { cx } from "../utils/cx";
import { useStableId } from "../utils/use-stable-id";
import { ReleaseCard, ReleasePage } from "./release-view";
import type { OrbitRelease } from "../types";

interface ChangesPaneProps {
  id: string;
  releases: OrbitRelease[];
  unreadVersions: Set<string>;
  onRead: (version: string) => void;
  /** `true` when the focus should go back to the rail's button: Escape or the close button. */
  onClose: (returnFocus: boolean) => void;
  /** On the version that is open here. */
  onEnlarge: () => void;
  memory: ChangesMemory;
}

/**
 * What changed, over the foot of the window on the rail's left, where the variants pane is: a card
 * for each version, and the version as the pane's next page, as the panel opens a thread. Opening a
 * version reads it. A non-modal dialog, as the variants pane: Escape goes back a page and then
 * closes it, a press outside closes it.
 */
export function ChangesPane({ id, releases, unreadVersions, onRead, onClose, onEnlarge, memory: kept }: ChangesPaneProps) {
  const { labels, settings, language, tourStep } = useAnnotations();
  const paneRef = useRef<HTMLDivElement>(null);
  const titleId = useStableId("orbit-changes-title");
  const listed = releases.filter((r) => changeCount(r) > 0);
  // In the tour the focus is on its card, and the card and the scrim around the pane aren't outside it.
  const touring = tourStep !== null;
  // It opens where it was left: on the version that was open, scrolled as it was. Not in the tour,
  // whose step is about the list: opened there, it has a memory of its own, and the rail's stays as it was.
  const [memory] = useState(() => (touring ? createChangesMemory() : kept));
  const [restored] = useState(() => listed.find((r) => r.version === memory.version) ?? null);
  const { page: release, isOpen, backRef, openerRef, open, back } = usePaged<OrbitRelease>(paneRef, restored);
  const listScroll = useRememberedScroll<HTMLDivElement>(memory.list);

  const goBack = () => {
    memory.version = null;
    back();
  };

  useEffect(() => {
    if (restored) {
      // On its version, the focus is on Back (`usePaged`), and Back goes to its card.
      openerRef.current = paneRef.current?.querySelector<HTMLElement>(
        `[data-orbit-release="${CSS.escape(restored.version)}"]`
      ) ?? null;
      return;
    }
    if (touring) return;
    paneRef.current?.querySelector<HTMLElement>(".orbit-icon-button:not([data-orbit-enlarge])")?.focus();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const active = document.activeElement as HTMLElement | null;
      const inside = paneRef.current?.contains(active);
      if (!inside && !active?.closest("[data-orbit-changes-toggle]")) return;
      // Handled: closing moves the focus, and the tour must not take the same key to end.
      e.preventDefault();
      if (inside && isOpen) goBack();
      else onClose(true);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement;
      if (touring) return;
      // The rail's own button toggles the pane itself.
      if (paneRef.current?.contains(target) || target.closest("[data-orbit-changes-toggle]")) return;
      onClose(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [onClose, isOpen, back, touring, memory]);

  const actions = React.createElement(
    "div",
    { className: "orbit-panel__actions" },
    React.createElement(
      "button",
      {
        type: "button",
        className: "orbit-icon-button",
        "data-orbit-enlarge": "",
        disabled: touring,
        title: labels.overviewEnlarge,
        "aria-label": labels.overviewEnlarge,
        onClick: onEnlarge,
      },
      React.createElement(MaximizeIcon, { size: 16 })
    ),
    React.createElement(
      "button",
      {
        type: "button",
        className: "orbit-icon-button",
        "aria-label": labels.changesClose,
        onClick: () => onClose(true),
      },
      React.createElement(XIcon, { size: 16 })
    )
  );

  return React.createElement(
    "div",
    {
      ref: paneRef,
      id,
      role: "dialog",
      "aria-labelledby": titleId,
      [ORBIT_UI_ATTR]: "",
      "data-orbit-changes-pane": "",
      lang: language,
      className: "orbit-root orbit-variants orbit-glass-pane orbit-animate-in",
      style: { width: settings.panelWidth, height: settings.panelHeight },
    },
    React.createElement(
      "div",
      { className: cx("orbit-panel__page", "orbit-panel__page--list", !isOpen && "orbit-panel__page--in") },
      React.createElement(
        "div",
        { className: "orbit-variants__header" },
        React.createElement("h2", { id: titleId, className: "orbit-variants__heading" }, labels.changes),
        actions
      ),
      React.createElement(
        "div",
        { ref: listScroll.ref, onScroll: listScroll.onScroll, className: "orbit-list" },
        ...listed.map((r) =>
          React.createElement(ReleaseCard, {
            key: r.version,
            release: r,
            isNew: unreadVersions.has(r.version),
            onOpen: (e: React.MouseEvent<HTMLElement>) => {
              memory.version = r.version;
              memory.page.top = 0;
              open(r, e.currentTarget);
              onRead(r.version);
            },
          })
        )
      )
    ),
    React.createElement(
      "div",
      { className: cx("orbit-panel__page", "orbit-panel__page--thread", isOpen && "orbit-panel__page--in") },
      release &&
        React.createElement(
          React.Fragment,
          null,
          React.createElement(
            "div",
            { className: "orbit-panel__header" },
            React.createElement(
              "button",
              {
                ref: backRef,
                type: "button",
                className: "orbit-back",
                onClick: goBack,
                "aria-label": fill(labels.threadBack, { view: labels.changes }),
              },
              React.createElement(ChevronLeftIcon, { size: 16 }),
              labels.changes
            ),
            actions
          ),
          React.createElement(ReleasePage, { key: release.version, release, memory: memory.page })
        )
    )
  );
}
