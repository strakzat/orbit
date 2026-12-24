/** A box in the page's own pixels, from the frame's top left. */
export interface PreviewBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Size {
  width: number;
  height: number;
}

/** How the page lies in the window: `x` and `y` from the window's top left, in its pixels. */
export interface PreviewPlacement {
  scale: number;
  x: number;
  y: number;
}

/** Around the element, so it's seen in its surroundings. */
const ROOM = 48;
/** Around the whole page. */
const MARGIN = 16;

/**
 * Where the page goes in the preview's window. Without an element, all of it. With one, the element
 * in the middle and never larger than it is, the page to the window's edges as long as it reaches.
 */
export function placePreview(window: Size, page: Size, el: PreviewBox | null): PreviewPlacement {
  const whole = Math.min((window.width - MARGIN * 2) / page.width, (window.height - MARGIN * 2) / page.height, 1);
  const scale = el
    ? Math.max(
        whole,
        Math.min(1, (window.width - ROOM * 2) / Math.max(el.width, 1), (window.height - ROOM * 2) / Math.max(el.height, 1))
      )
    : whole;
  const along = (room: number, size: number, middle: number) => {
    const scaled = size * scale;
    if (!el || scaled <= room) return (room - scaled) / 2;
    return Math.min(0, Math.max(room - scaled, room / 2 - middle * scale));
  };
  return {
    scale,
    x: along(window.width, page.width, el ? el.left + el.width / 2 : 0),
    y: along(window.height, page.height, el ? el.top + el.height / 2 : 0),
  };
}

/** What of `el` shows in the page, or null: scrolled out of a box of its own there is nothing to see. */
export function shownPart(el: PreviewBox, page: Size): PreviewBox | null {
  const left = Math.max(el.left, 0);
  const top = Math.max(el.top, 0);
  const width = Math.min(el.left + el.width, page.width) - left;
  const height = Math.min(el.top + el.height, page.height) - top;
  return width > 0 && height > 0 ? { left, top, width, height } : null;
}
