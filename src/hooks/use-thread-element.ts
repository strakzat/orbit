import { useEffect, useState } from "react";
import { useAnnotations } from "../context/use-annotations";
import { findElementByAnnotationId } from "../utils/find-element";
import type { PanelThread } from "../components/thread-page";

/**
 * The element a thread is about, also after its page was gone to. Looked for until it's there: a
 * route renders a frame later, and a variant when the project gets to it.
 */
export function useThreadElement(
  thread: PanelThread | null,
  /** It's there: the panel scrolls it into view. Stable, as a new one looks again. */
  onFound?: (el: HTMLElement) => void
): HTMLElement | null {
  const { currentRoute, threadVariantsApplied } = useAnnotations();
  const [found, setFound] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!thread) {
      setFound(null);
      return;
    }
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(look);
    });
    function look() {
      frame = 0;
      const el =
        thread!.kind === "annotation"
          ? findElementByAnnotationId(thread!.annotation.elementId || thread!.annotation.id)
          : findElementByAnnotationId(thread!.annotationId, thread!.label || undefined);
      setFound(el);
      if (!el) return;
      observer.disconnect();
      onFound?.(el);
    }
    observer.observe(document.body, { childList: true, subtree: true });
    frame = requestAnimationFrame(look);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
    // Again after a variant: the element may only exist in the one the thread was written in.
  }, [thread, currentRoute, threadVariantsApplied, onFound]);

  return found;
}
