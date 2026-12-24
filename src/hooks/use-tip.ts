import { useEffect, useLayoutEffect, useRef, useState } from "react";

// The element to its tooltip, and the tooltip to the edge of the window.
const GAP = 4;
const EDGE = 8;

/**
 * A tooltip in `document.body`, only there while it shows: inside a list it was cut off by the panel
 * and pushed the list's scroll height around. Under its button, above it without the room. A short
 * wait on hover, at once for the keyboard.
 */
export function useTip<Tip extends HTMLElement>() {
  const [open, setOpen] = useState<"hover" | "focus" | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const tipRef = useRef<Tip>(null);

  // Measured before it paints.
  useLayoutEffect(() => {
    if (!open || !anchorRef.current || !tipRef.current) return setPlace(null);
    const anchor = anchorRef.current.getBoundingClientRect();
    const { width, height } = tipRef.current.getBoundingClientRect();
    const below = anchor.bottom + GAP + height + EDGE <= window.innerHeight;
    setPlace({
      left: Math.max(EDGE, Math.min(anchor.left, window.innerWidth - width - EDGE)),
      top: below ? anchor.bottom + GAP : Math.max(EDGE, anchor.top - GAP - height),
    });
  }, [open]);

  // It stays where it was measured, so it goes when its button moves.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(null);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return {
    open,
    place,
    anchorRef,
    tipRef,
    close: () => setOpen(null),
    anchorProps: {
      onMouseEnter: () => setOpen((now) => now ?? "hover"),
      onMouseLeave: () => setOpen((now) => (now === "hover" ? null : now)),
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(":focus-visible")) setOpen("focus");
      },
      onBlur: () => setOpen(null),
      // Escape closes the innermost first: the tooltip, not the thread around it.
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key !== "Escape" || !open) return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(null);
      },
    },
  };
}
