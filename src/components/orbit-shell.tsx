import React, { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ChangesContext, createChangesMemory, type Changes } from "../context/changes-context";
import { FrameContext } from "../context/frame-context";
import { OverviewBarContext, type OverviewBar } from "../context/overview-bar-context";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { useChanges } from "../hooks/use-changes";
import { useAnnotationStyles } from "../styles/inject";
import { SHELL_LAYOUT_CSS } from "../styles/rules";
import { changeCount } from "../utils/changelog";
import { cx } from "../utils/cx";
import { AnnotationPanel } from "./annotation-panel";
import { OrbitRail } from "./orbit-rail";
import type { OrbitRelease, OrbitShellProps } from "../types";

const NO_RELEASES: OrbitRelease[] = [];

// Layout effect in the browser: the rail and the tour are there before the first paint. On the
// server the plain effect, which does not warn there.
const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Orbit around a project: the app in a frame on top, its corners rounded at the foot, and the rail
 * behind it on black with Orbit's controls and, opt-in, the project's variants. Inside an
 * `AnnotationProvider`. Renders the panel itself; a project does not add `AnnotationPanel` too.
 *
 * The frame is the containing block of every fixed element inside it, and the app scrolls in a box
 * within it, so the project's own fixed layers stay above the rail. Its portals do with
 * `useOrbitFrame()`. The app's root takes the frame's height with `100%`, not `100vh`. A site
 * that depends on the window's scroll passes `frame={false}`: the rail is then laid over the foot
 * of the window and the page is left as it was.
 */
export function OrbitShell({ children, variants, changelog = NO_RELEASES, frame = true }: OrbitShellProps) {
  useAnnotationStyles();

  // Feedback says which variants it was written in: the provider reads them as it is sent.
  const { registerVariants, panelExpanded, pageCovered, project, settings } = useAnnotationsSafe();
  useEffect(() => {
    registerVariants(variants);
    // Gone with the shell: later feedback is not said to be in variants that are no longer there.
    return () => registerVariants(undefined);
  });

  // Passing a changelog is the opt-in. Nothing to show in any version: no changes.
  const { unreadVersions, unreadCount, markRead } = useChanges(project || settings.projectName, changelog);
  const [changesMemory] = useState(createChangesMemory);
  const changes = useMemo<Changes | null>(() => {
    const releases = changelog.filter((r) => changeCount(r) > 0);
    return releases.length ? { releases, unreadVersions, unreadCount, markRead, memory: changesMemory } : null;
  }, [changelog, unreadVersions, unreadCount, markRead, changesMemory]);

  const [mounted, setMounted] = useState(false);
  useIsomorphicLayoutEffect(() => setMounted(true), []);
  const [bar, setBar] = useState<OverviewBar | null>(null);
  const [frameElement, setFrameElement] = useState<HTMLElement | null>(null);

  // Behind the overview the app is out of sight, so out of reach too.
  useEffect(() => {
    if (!frameElement || !pageCovered) return;
    frameElement.setAttribute("inert", "");
    return () => frameElement.removeAttribute("inert");
  }, [frameElement, pageCovered]);

  const chrome = mounted
    ? [
        React.createElement(
          ChangesContext.Provider,
          { key: "orbit", value: changes },
          React.createElement(OrbitRail, { variants, version: changelog[0]?.version, overlay: !frame, onBar: setBar }),
          React.createElement(OverviewBarContext.Provider, { value: bar }, React.createElement(AnnotationPanel))
        ),
      ]
    : [];

  if (!frame) return React.createElement(React.Fragment, null, children, ...chrome);

  return React.createElement(
    FrameContext.Provider,
    { value: frameElement },
    // Not `orbit-root`: the reset would reach the project's own elements in the frame.
    React.createElement(
      "div",
      { className: cx("orbit-shell", panelExpanded && "orbit-shell--away") },
      // In the server's HTML too, before the sheet is injected (SHELL_LAYOUT_CSS).
      React.createElement("style", { "data-orbit-shell": "" }, SHELL_LAYOUT_CSS),
      React.createElement(
        "div",
        { ref: setFrameElement, className: "orbit-frame" },
        React.createElement("div", { className: "orbit-frame__scroll" }, children)
      ),
      ...chrome
    )
  );
}
