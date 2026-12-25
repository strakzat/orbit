import React, { useState, useEffect, useCallback, useRef } from "react";
import { useAnnotationsSafe } from "../context/use-annotations-safe";
import { useComments } from "../hooks/use-comments";
import { useAnnotationStyles, useInspectorCursor } from "../styles/inject";
import { cx } from "../utils/cx";
import { componentOf, getElementLabel, getLocator, type ComponentRef } from "../utils/element-id";
import { levelsFrom, pickArea } from "../utils/pick-element";
import { getBubblePlacement } from "../utils/popover-position";
import { CommentForm } from "./comment-form";
import { Spotlight, spotlightAnchor } from "./spotlight";
import { useStableId } from "../utils/use-stable-id";
import { fill } from "../labels";
import { ComponentIcon, InstanceIcon } from "../icons";
import { ORBIT_UI_ATTR } from "../constants";
import type { AnnotationLabels } from "../types";

const DATA_INSPECTOR = ORBIT_UI_ATTR;

/** On the rail's toggle, so the focus can go back to it. */
export const INSPECTOR_TOGGLE_ATTR = "data-orbit-inspector-toggle";

const focusToggle = () => document.querySelector<HTMLElement>(`[${INSPECTOR_TOGGLE_ATTR}]`)?.focus();

interface SelectedElement {
  el: HTMLElement;
  path: string;
  label: string;
  /** The component the element is part of, when the project marked one. */
  component: ComponentRef | null;
}

/** What feedback goes on: the picked element, or every instance of its component. */
type Scope = "element" | "component";

/** What the pointer is over: the levels under it, innermost first, and which one is lit. */
interface Hover {
  levels: HTMLElement[];
  index: number;
}

const BUBBLE_WIDTH = 320;
// The bubble once it has opened up for a few lines: below the element only if that fits.
const BUBBLE_HEIGHT = 140;
// What the bubble needs around the field: its padding and the row with the send button.
const BUBBLE_CHROME = 64;
const BUBBLE_MARGIN = 12;

function isInspectorUI(el: HTMLElement): boolean {
  let current: HTMLElement | null = el;
  while (current) {
    if (current.hasAttribute(DATA_INSPECTOR)) return true;
    current = current.parentElement;
  }
  return false;
}

function isAnnotationButton(el: HTMLElement): boolean {
  let current: HTMLElement | null = el;
  while (current) {
    if (current.hasAttribute("data-annotation-button")) return true;
    current = current.parentElement;
  }
  return false;
}

/**
 * Instance ◇ or Component ❖: Radial's pill as a radio group, icons only, each with a tooltip
 * that says what it means. Only there when the element is part of a component; the instance
 * is the default, since feedback is usually about the one in front of you.
 */
function ScopeChoice({
  scope,
  onScope,
  name,
  labels,
}: {
  scope: Scope;
  onScope: (scope: Scope) => void;
  /** The component's name, in the tooltips. */
  name: string;
  labels: AnnotationLabels;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const tipId = useStableId("orbit-scope-tip");
  const options: [Scope, string, string, typeof ComponentIcon][] = [
    ["element", labels.scopeInstance, fill(labels.scopeInstanceHint, { name }), InstanceIcon],
    ["component", labels.scopeComponent, fill(labels.scopeComponentHint, { name }), ComponentIcon],
  ];

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    // The arrows are the group's here, not the page's.
    e.stopPropagation();
    const next = options.findIndex(([value]) => value !== scope);
    onScope(options[next][0]);
    groupRef.current?.querySelectorAll<HTMLElement>("[role=radio]")[next]?.focus();
  };

  return React.createElement(
    "div",
    {
      ref: groupRef,
      role: "radiogroup",
      "aria-label": labels.scopeLabel,
      className: "orbit-segments orbit-scope",
      onKeyDown,
    },
    ...options.map(([value, label, hint, Icon]) =>
      React.createElement(
        "button",
        {
          key: value,
          type: "button",
          role: "radio",
          "aria-checked": scope === value,
          "aria-label": label,
          "aria-describedby": `${tipId}-${value}`,
          tabIndex: scope === value ? 0 : -1,
          className: "orbit-segment",
          onClick: () => onScope(value),
        },
        React.createElement(Icon, { size: 14 }),
        React.createElement(
          "span",
          { id: `${tipId}-${value}`, role: "tooltip", className: "orbit-scope__tip" },
          React.createElement("span", { className: "orbit-scope__tip-title" }, label),
          hint
        )
      )
    )
  );
}

/**
 * The comment, and nothing else: a bubble under the picked element with a field and a send
 * button, and inside a component the choice between this instance and the component.
 */
function CommentBubble({
  selected,
  scope,
  onScope,
  anchor,
  onSent,
}: {
  selected: SelectedElement;
  scope: Scope;
  onScope: (scope: Scope) => void;
  /** The spotlight around the element: the bubble's corner goes on its corner, clear of the tag. */
  anchor: ReturnType<typeof spotlightAnchor>;
  /** After the comment is in: picking is done, so the bubble and the inspector close. */
  onSent: () => void;
}) {
  const { commentsConfig, allAnnotations, labels, language } = useAnnotationsSafe();

  // On the component, the feedback is kept under a selector every instance answers to.
  const component = scope === "component" ? selected.component : null;
  // An annotated element is named by its annotation, as the annotation's own feedback is.
  const annotation = component ? undefined : allAnnotations.find((a) => a.id === selected.path);

  const { sendComment } = useComments({
    apiBase: commentsConfig?.apiBase ?? "",
    project: commentsConfig?.project ?? "",
    annotationId: component ? component.locator : selected.path,
    label: component ? getElementLabel(component.el) : annotation?.title ?? selected.label,
    // Only sending: the bubble shows no thread, so there is nothing to fetch.
    enabled: false,
    // Also on one instance, for the trail: `annotationId` says which of the two it is.
    component: selected.component?.name,
    target: selected.el,
  });

  const area = pickArea();
  const { style, above } = getBubblePlacement(anchor.box, area, BUBBLE_WIDTH, BUBBLE_HEIGHT, anchor.foot);
  // It grows with the text, away from where it is anchored. It stops at the edge of the frame,
  // and the field scrolls: moving it while someone types would be worse.
  const room =
    typeof style.top === "number"
      ? area.bottom - BUBBLE_MARGIN - style.top
      : window.innerHeight - (style.bottom as number) - area.top - BUBBLE_MARGIN;

  return React.createElement(
    "div",
    {
      className: cx("orbit-root orbit-bubble orbit-glass-pane orbit-animate-in", above && "orbit-bubble--above"),
      style: { ...style, "--orbit-composer-max": `${room - BUBBLE_CHROME}px` } as React.CSSProperties,
      lang: language,
      role: "group",
      "aria-label": fill(labels.formOn, { label: component ? component.name : selected.label }),
      [DATA_INSPECTOR]: "",
    },
    React.createElement(CommentForm, {
      autoFocus: true,
      tools:
        selected.component &&
        React.createElement(ScopeChoice, { scope, onScope, name: selected.component.name, labels }),
      // Placing is done here: the screenshot and the upload go on behind it, and the pin is there
      // at once. A failure comes back as a toast (`FeedbackToasts`), with the text.
      onSubmit: async (data: { auteur: string; comment: string }) => {
        sendComment(data);
        onSent();
      },
    })
  );
}

export function Inspector() {
  useAnnotationStyles();

  const {
    commentsConfig,
    inspectorActive: active,
    setInspectorActive: setActive,
    pageCovered,
    labels,
    tourStep,
  } = useAnnotationsSafe();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [hover, setHover] = useState<Hover | null>(null);
  const [selected, setSelected] = useState<SelectedElement | null>(null);
  const [scope, setScope] = useState<Scope>("element");
  // Bumped on scroll and resize: the rects are read at render, from the elements.
  const [, setTick] = useState(0);
  const hitRef = useRef<HTMLElement | null>(null);
  // What the status region says once the inspector has closed itself after a send.
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(""), 4000);
    return () => window.clearTimeout(id);
  }, [notice]);

  // From the overview the page first comes back: picked on its way, it would be missed.
  const picking = active && !pageCovered;
  useInspectorCursor(picking && !selected);

  useEffect(() => {
    if (active) return;
    setHover(null);
    setSelected(null);
    hitRef.current = null;
  }, [active]);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!picking || selected) return;
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (el === hitRef.current) return;
      hitRef.current = el;
      if (!el || isInspectorUI(el)) {
        setHover(null);
        return;
      }
      const levels = levelsFrom(el);
      setHover(levels.length ? { levels, index: 0 } : null);
    },
    [picking, selected]
  );

  const handleClick = useCallback(
    (e: MouseEvent) => {
      if (!picking) return;
      const el = e.target as HTMLElement;
      if (isInspectorUI(el)) return;

      // The rail's: opening the panel ends the picking itself.
      if (isAnnotationButton(el)) return;

      e.preventDefault();
      e.stopPropagation();

      // With an element picked, a click beside its popover lets go of it rather than picking
      // another: the next click picks again.
      if (selected) {
        setSelected(null);
        return;
      }

      // The lit level when the pointer is still on what it lit; anything else (a click
      // while a popover is open, a touch without hover) resolves the same way.
      const levels = hover && hitRef.current === el ? hover.levels : levelsFrom(el);
      const target = levels.length
        ? levels[Math.min(hover && hitRef.current === el ? hover.index : 0, levels.length - 1)]
        : null;
      if (!target) return;

      setSelected({
        el: target,
        path: getLocator(target),
        label: getElementLabel(target),
        component: componentOf(target),
      });
      setScope("element");
      setHover(null);
      hitRef.current = null;
    },
    [picking, hover, selected]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (selected) {
          setSelected(null);
          focusToggle();
        } else if (active) {
          // First: a panel that comes back takes it from there.
          focusToggle();
          setActive(false);
        }
        return;
      }

      // ↑ to the element around the lit one, ↓ back toward the one under the pointer.
      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && hover && !selected) {
        e.preventDefault();
        const step = e.key === "ArrowUp" ? 1 : -1;
        const index = Math.max(0, Math.min(hover.levels.length - 1, hover.index + step));
        if (index !== hover.index) setHover({ ...hover, index });
      }
    },
    [active, hover, selected, setActive]
  );

  useEffect(() => {
    if (!active) return;
    document.addEventListener("mousemove", handleMouseMove, true);
    document.addEventListener("click", handleClick, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousemove", handleMouseMove, true);
      document.removeEventListener("click", handleClick, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [active, handleMouseMove, handleClick, handleKeyDown]);

  // The spotlight follows its element through scrolling and resizing.
  useEffect(() => {
    if (!active) return;
    const update = () => setTick((t) => t + 1);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [active]);

  if (!mounted || !commentsConfig) return null;

  // The toggle is the rail's (`OrbitShell`); this is the picking itself.
  // Picking mode changes how the whole page behaves, so it is announced rather
  // than left to the button's colour.
  const announcement = React.createElement(
    "div",
    { key: "status", className: "orbit-root orbit-sr-only orbit-sr-only--pinned", role: "status" },
    notice || (active && !selected ? labels.inspectorActive : "")
  );

  const lit = selected ? selected.el : hover ? hover.levels[hover.index] : null;
  const litRect = lit?.isConnected ? lit.getBoundingClientRect() : null;

  // Radial's spotlight, while picking.
  const spotlight = picking
    ? React.createElement(Spotlight, {
        key: "spotlight",
        el: lit,
        keys: !selected && hover && hover.levels.length > 1 ? `${hover.index + 1}/${hover.levels.length} ↑↓` : null,
        still: !!selected,
      })
    : null;

  const popover =
    selected && litRect
      ? React.createElement(CommentBubble, {
          // A new bubble, with an empty field, for every element picked.
          key: selected.path,
          selected,
          scope,
          onScope: setScope,
          // The spotlight says where it drew the ring and the tag.
          anchor: spotlightAnchor(litRect),
          onSent: () => {
            focusToggle();
            setActive(false);
            // Practice is placed nowhere, so it isn't said to be.
            if (tourStep === null) setNotice(labels.feedbackPlaced);
          },
        })
      : null;

  return React.createElement(React.Fragment, null, announcement, spotlight, popover);
}
