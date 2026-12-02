"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

/**
 * Swipe down to close a bottom sheet (spec 68 A3). Spread the returned
 * handlers on the sheet's header or grabber: the sheet follows the finger and
 * closes when pulled past a third of its height or flicked down; otherwise it
 * springs back. Touch and pen only, so a mouse still clicks buttons normally.
 * Under reduced motion it still closes, without the follow.
 */
export function useSheetSwipe(sheet: RefObject<HTMLElement | null>, onClose: () => void) {
  const start = useRef<{ y: number; t: number } | null>(null);

  function move(y: number, animate: boolean) {
    const el = sheet.current;
    if (!el) return;
    el.style.transition = animate ? "transform 200ms ease-out" : "none";
    el.style.transform = y > 0 ? `translateY(${y}px)` : "";
  }

  return {
    onPointerDown(event: PointerEvent) {
      if (event.pointerType === "mouse") return;
      start.current = { y: event.clientY, t: event.timeStamp };
      (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    },
    onPointerMove(event: PointerEvent) {
      if (!start.current) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      move(Math.max(0, event.clientY - start.current.y), false);
    },
    onPointerUp(event: PointerEvent) {
      const s = start.current;
      start.current = null;
      if (!s) return;
      const dy = event.clientY - s.y;
      const height = sheet.current?.getBoundingClientRect().height ?? 400;
      const flick = dy > 40 && dy / Math.max(1, event.timeStamp - s.t) > 0.6;
      if (dy > height / 3 || flick) {
        move(0, false);
        onClose();
      } else move(0, true);
    },
    onPointerCancel() {
      start.current = null;
      move(0, true);
    },
  };
}
