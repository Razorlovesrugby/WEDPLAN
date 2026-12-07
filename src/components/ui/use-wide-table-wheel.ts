"use client";

import { useEffect, type RefObject } from "react";
import { splitWheel, wheelPixels } from "@/lib/wheel";

function verticalScroller(from: HTMLElement | null): HTMLElement {
  for (let el = from; el; el = el.parentElement) {
    const overflowY = getComputedStyle(el).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && el.scrollHeight > el.clientHeight) return el;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * For a table that scrolls sideways inside its card: a wheel or two-finger
 * trackpad swipe over it moves the table sideways or the page up and down,
 * whichever way it mostly goes (spec 70 F2). Done here rather than left to the
 * browser, which got it wrong both ways (see `src/lib/wheel.ts`). Touch is
 * untouched (it sends no wheel events), and so is a pinch (`ctrlKey`).
 */
export function useWideTableWheel(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return; // A pinch, or Ctrl+wheel zoom.
      if (box.scrollWidth <= box.clientWidth) return; // Nothing sideways: the browser already gets it right.
      const { x, y } = splitWheel(event.deltaX, event.deltaY, event.shiftKey);
      event.preventDefault();
      if (x) box.scrollLeft += wheelPixels(x, event.deltaMode, box.clientWidth);
      if (y) {
        const page = verticalScroller(box.parentElement);
        page.scrollTop += wheelPixels(y, event.deltaMode, page.clientHeight);
      }
    };
    // Not passive: preventDefault is what stops the browser routing the gesture itself.
    box.addEventListener("wheel", onWheel, { passive: false });
    return () => box.removeEventListener("wheel", onWheel);
  }, [ref]);
}
