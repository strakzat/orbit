import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAnnotations } from "../context/use-annotations";
import { ORBIT_UI_ATTR } from "../constants";
import { ExternalLinkIcon } from "../icons";
import { cx } from "../utils/cx";
import { ringRadius } from "../utils/pick-element";
import { placePreview, shownPart, type PreviewBox } from "../utils/preview";
import { placeTrail } from "../utils/route-matching";

const RING_PAD = 4;
const PAGE_RADIUS = 12;
// A page renders a moment after it was gone to: until then nothing is missing.
const MISSING_AFTER_MS = 800;

interface PagePreviewProps {
  /** The frame with the project in it. */
  frame: HTMLElement;
  /** What the open thread is about, once it's on the page. */
  el: HTMLElement | null;
  /** A thread is open, so there is an element to show. */
  isAbout: boolean;
  /** Reads the thread on the page itself. */
  onOpenPage?: () => void;
}

/** Scrolls `el` to the middle of every box in the frame it scrolls in. Not `scrollIntoView`, which
    would scroll the shell too: the frame lies partly outside it here. */
function bringToMiddle(el: HTMLElement, frame: HTMLElement) {
  for (let box = el.parentElement; box && box !== frame; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth) continue;
    const { overflowX, overflowY } = getComputedStyle(box);
    const scale = frame.getBoundingClientRect().width / frame.offsetWidth || 1;
    const at = el.getBoundingClientRect();
    const around = box.getBoundingClientRect();
    const height = at.height / scale;
    // Of something taller than the box, its start.
    const above = Math.max((box.clientHeight - height) / 2, 24);
    if (/auto|scroll/.test(overflowY)) box.scrollTop += (at.top - around.top) / scale - above;
    if (/auto|scroll/.test(overflowX)) {
      box.scrollLeft += (at.left - around.left) / scale - Math.max((box.clientWidth - at.width / scale) / 2, 24);
    }
  }
}

/**
 * The project's own page in a window beside the thread, on the element the thread is about. Not a
 * copy: the frame itself, which lies behind the overview, made smaller and laid over this window. So
 * it is what the viewer has, signed in and in the thread's variants, and nothing loads twice.
 */
export function PagePreview({ frame, el, isAbout, onOpenPage }: PagePreviewProps) {
  const { labels, currentRoute } = useAnnotations();
  const windowRef = useRef<HTMLDivElement>(null);
  const [isWhole, setIsWhole] = useState(false);
  const [lit, setLit] = useState<{ area: PreviewBox; ring: PreviewBox | null; radius?: string } | null>(null);
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    setIsMissing(false);
    if (!isAbout || el) return;
    const timer = window.setTimeout(() => setIsMissing(true), MISSING_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [isAbout, el, currentRoute]);

  // The frame is the shell's: it gets its place back when the preview goes.
  useLayoutEffect(() => {
    return () => {
      frame.removeAttribute("data-orbit-preview");
      frame.style.transform = "";
      frame.style.clipPath = "";
    };
  }, [frame]);

  useLayoutEffect(() => {
    let request = 0;
    const place = () => {
      request = 0;
      const box = windowRef.current?.getBoundingClientRect();
      const shell = frame.parentElement?.getBoundingClientRect();
      // A narrow window has no room for it: then it isn't laid out, and the frame stays behind.
      if (!box?.width || !shell || !frame.offsetWidth) {
        frame.removeAttribute("data-orbit-preview");
        frame.style.transform = "";
        frame.style.clipPath = "";
        setLit(null);
        return;
      }
      const page = { width: frame.offsetWidth, height: frame.offsetHeight };
      let about: PreviewBox | null = null;
      if (el?.isConnected) {
        // Measured as the frame lies now, also halfway its move.
        const now = frame.getBoundingClientRect();
        const scale = now.width / page.width || 1;
        const at = el.getBoundingClientRect();
        about = shownPart(
          {
            left: (at.left - now.left) / scale,
            top: (at.top - now.top) / scale,
            width: at.width / scale,
            height: at.height / scale,
          },
          page
        );
      }
      const { scale, x, y } = placePreview(box, page, isWhole ? null : about);
      const area = {
        left: Math.max(x, 0),
        top: Math.max(y, 0),
        width: Math.min(x + page.width * scale, box.width) - Math.max(x, 0),
        height: Math.min(y + page.height * scale, box.height) - Math.max(y, 0),
      };
      if (!frame.hasAttribute("data-orbit-preview")) {
        // Where it is now, written so the move has a start.
        frame.style.clipPath = "inset(0px 0px 0px 0px round 0px)";
        frame.style.transform = "translate(0px, 0px) scale(1)";
        frame.setAttribute("data-orbit-preview", "");
        frame.getBoundingClientRect();
      }
      const inset = [
        (area.top - y) / scale,
        page.width - (area.left + area.width - x) / scale,
        page.height - (area.top + area.height - y) / scale,
        (area.left - x) / scale,
      ].map((n) => `${Math.max(n, 0)}px`);
      frame.style.clipPath = `inset(${inset.join(" ")} round ${PAGE_RADIUS / scale}px)`;
      frame.style.transform = `translate(${box.left - shell.left - frame.offsetLeft + x}px, ${
        box.top - shell.top - frame.offsetTop + y
      }px) scale(${scale})`;
      const next = {
        area: { ...area, left: area.left + box.left, top: area.top + box.top },
        ring: about && {
          left: about.left * scale + x - area.left - RING_PAD,
          top: about.top * scale + y - area.top - RING_PAD,
          width: about.width * scale + RING_PAD * 2,
          height: about.height * scale + RING_PAD * 2,
        },
        radius: el ? ringRadius(el, RING_PAD) : undefined,
      };
      setLit((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    const again = () => {
      if (!request) request = requestAnimationFrame(place);
    };

    if (el) bringToMiddle(el, frame);
    place();
    const observer = new ResizeObserver(again);
    observer.observe(windowRef.current!);
    observer.observe(frame);
    if (el) observer.observe(el);
    // What loads above the element moves it without changing its size.
    const content = frame.querySelector(".orbit-frame__scroll")?.firstElementChild;
    if (content) observer.observe(content);
    frame.addEventListener("scroll", again, true);
    window.addEventListener("resize", again);
    return () => {
      observer.disconnect();
      frame.removeEventListener("scroll", again, true);
      window.removeEventListener("resize", again);
      if (request) cancelAnimationFrame(request);
    };
  }, [frame, el, isWhole, currentRoute]);

  const zoom = (whole: boolean, text: string) =>
    React.createElement(
      "button",
      {
        type: "button",
        className: cx("orbit-tab", isWhole === whole && "orbit-tab--active"),
        "aria-pressed": isWhole === whole,
        onClick: () => setIsWhole(whole),
      },
      text
    );

  return React.createElement(
    React.Fragment,
    null,
    React.createElement(
      "section",
      { className: "orbit-preview", "aria-label": labels.preview },
      React.createElement(
        "div",
        { className: "orbit-preview__head" },
        React.createElement("span", { className: "orbit-preview__page" }, placeTrail(currentRoute, "", labels.placeHome)),
        el &&
          React.createElement(
            "div",
            { className: "orbit-pills", role: "group", "aria-label": labels.preview },
            zoom(false, labels.previewElement),
            zoom(true, labels.previewPage)
          ),
        onOpenPage &&
          React.createElement(
            "button",
            {
              type: "button",
              className: "orbit-icon-button",
              title: labels.previewOpen,
              "aria-label": labels.previewOpen,
              onClick: onOpenPage,
            },
            React.createElement(ExternalLinkIcon, { size: 16 })
          )
      ),
      React.createElement("div", { ref: windowRef, className: "orbit-preview__window" }),
      React.createElement("p", { className: "orbit-preview__note", role: "status" }, isMissing ? labels.previewMissing : "")
    ),
    // Over the frame, which is over the overview: so not in it.
    lit &&
      createPortal(
        React.createElement(
          "div",
          { className: "orbit-root orbit-preview__light", style: lit.area, "aria-hidden": true, [ORBIT_UI_ATTR]: "" },
          lit.ring &&
            React.createElement("div", { className: "orbit-preview__ring", style: { ...lit.ring, borderRadius: lit.radius } })
        ),
        document.body
      )
  );
}
