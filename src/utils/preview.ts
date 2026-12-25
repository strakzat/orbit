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

/** How the page lies: `x` and `y` from the window's top left, in its pixels. */
export interface PreviewPlacement {
  scale: number;
  x: number;
  y: number;
}

/** Around the element, so it's seen in its surroundings. */
const ROOM = 48;
/**
 * Where the page goes for its element to be in the middle of the window, never larger than it is. The
 * page reaches the window's edges as long as there is enough of it.
 */
export function placePreview(window: Size, page: Size, el: PreviewBox): PreviewPlacement {
  const scale = Math.max(
    Math.min(window.width / page.width, window.height / page.height, 1),
    Math.min(1, (window.width - ROOM * 2) / Math.max(el.width, 1), (window.height - ROOM * 2) / Math.max(el.height, 1))
  );
  const along = (room: number, size: number, middle: number) => {
    const scaled = size * scale;
    if (scaled <= room) return (room - scaled) / 2;
    return Math.min(0, Math.max(room - scaled, room / 2 - middle * scale));
  };
  return {
    scale,
    x: along(window.width, page.width, el.left + el.width / 2),
    y: along(window.height, page.height, el.top + el.height / 2),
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
