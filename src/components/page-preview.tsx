import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useAnnotations } from "../context/use-annotations";
import { ringRadius } from "../utils/pick-element";
import { placePreview, shownPart, type PreviewBox } from "../utils/preview";

const RING_PAD = 4;
// A page renders a moment after it was gone to: until then nothing is missing.
const MISSING_AFTER_MS = 800;

interface PagePreviewProps {
  /** The frame with the project in it. */
  frame: HTMLElement;
  /** What the open thread is about, once it's on the page. */
  el: HTMLElement | null;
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

/** The colour the page is painted on, for where it doesn't reach: of its outer boxes, the innermost with one. */
function groundOf(frame: HTMLElement): string {
  let ground = getComputedStyle(frame).backgroundColor;
  const width = frame.offsetWidth * 0.9;
  for (let box = frame.firstElementChild; box instanceof HTMLElement && box.offsetWidth >= width; box = box.firstElementChild) {
    const color = getComputedStyle(box).backgroundColor;
    // Opaque, in any notation: a see-through one has "rgba" or a slash.
    if (!/^rgba|^transparent|\//.test(color)) ground = color;
  }
  return ground;
}

function release(frame: HTMLElement) {
  frame.removeAttribute("data-orbit-preview");
  for (const name of ["transform", "clip-path", "box-shadow"]) frame.style.removeProperty(name);
}

/**
 * The project's own page beside the thread, on the element the thread is about. Not a copy: the frame
 * itself, which the overview put out of the window and leaves an opening for. It is moved there until
 * the element is in the middle of the opening. So it is what the viewer has, signed in and in the
 * thread's variants, and nothing loads twice.
 */
export function PagePreview({ frame, el }: PagePreviewProps) {
  const { labels, currentRoute, panelExpanded } = useAnnotations();
  const windowRef = useRef<HTMLDivElement>(null);
  const [ring, setRing] = useState<(PreviewBox & { "--orbit-spotlight-radius": string }) | null>(null);
  // There, but not to be seen: in a closed tab, say.
  const [isHidden, setIsHidden] = useState(false);
  const [isMissing, setIsMissing] = useState(false);

  useEffect(() => {
    setIsMissing(false);
    if (el && !isHidden) return;
    const timer = window.setTimeout(() => setIsMissing(true), MISSING_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [el, isHidden, currentRoute]);

  // The frame is the shell's: it gets its place back when the preview goes.
  useLayoutEffect(() => () => release(frame), [frame]);

  useLayoutEffect(() => {
    let request = 0;
    const place = () => {
      request = 0;
      const box = windowRef.current?.getBoundingClientRect();
      const shell = frame.parentElement?.getBoundingClientRect();
      const page = { width: frame.offsetWidth, height: frame.offsetHeight };
      let about: PreviewBox | null = null;
      // A narrow window has no room for it: then it isn't laid out, and the page stays where it is.
      if (box?.width && shell && page.width && el?.isConnected) {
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
      setIsHidden(!!el && !!box?.width && !about);
      if (!about || !box || !shell || !panelExpanded) {
        release(frame);
        setRing(null);
        return;
      }
      const { scale, x, y } = placePreview(box, page, about);
      // From where the frame is without the move.
      const left = box.left - shell.left - frame.offsetLeft + x;
      const top = box.top - shell.top - frame.offsetTop + y;
      if (!frame.hasAttribute("data-orbit-preview")) {
        // From over the top, where the overview put it: written, so the move has a start.
        frame.style.clipPath = "inset(0px 0px 0px 0px round 0px 0px 0px 0px)";
        frame.style.transform = `translate(0px, ${-page.height}px) scale(1)`;
        frame.setAttribute("data-orbit-preview", "");
        frame.getBoundingClientRect();
      }
      // Only in the opening: what the page leaves open there is painted in its own ground.
      const x0 = box.left - shell.left - frame.offsetLeft;
      const y0 = box.top - shell.top - frame.offsetTop;
      const inset = [
        y0 - top,
        left + page.width * scale - x0 - box.width,
        top + page.height * scale - y0 - box.height,
        x0 - left,
      ];
      frame.style.clipPath = `inset(${inset.map((n) => `${n / scale}px`).join(" ")})`;
      frame.style.boxShadow = `0 0 0 ${Math.ceil(Math.max(page.width, page.height) / scale)}px ${groundOf(frame)}`;
      frame.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
      const next = {
        left: about.left * scale + x - RING_PAD,
        top: about.top * scale + y - RING_PAD,
        width: about.width * scale + RING_PAD * 2,
        height: about.height * scale + RING_PAD * 2,
        "--orbit-spotlight-radius": ringRadius(el!, RING_PAD),
      };
      setRing((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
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
  }, [frame, el, currentRoute, panelExpanded]);

  return React.createElement(
    "section",
    { ref: windowRef, className: "orbit-preview", "aria-label": labels.preview },
    ring && React.createElement("div", { className: "orbit-preview__ring", style: ring as React.CSSProperties, "aria-hidden": true }),
    React.createElement("p", { className: "orbit-preview__note", role: "status" }, isMissing ? labels.previewMissing : "")
  );
}
