/**
 * Splitting a wheel or two-finger trackpad gesture by axis (spec 70 F2).
 *
 * Left to the browser, a swipe over a table wider than its card went wrong
 * both ways: in Chrome on a Mac a swipe that drifted sideways at all was
 * handed whole to the table, so the page didn't move; in Chrome on an iPad
 * with a trackpad the table didn't scroll sideways at all (a finger did).
 * So the table moves itself sideways and the page up and down, from these.
 */

const LINE_PX = 16;

/** A wheel delta in pixels: `deltaMode` 0 is pixels, 1 lines, 2 pages. */
export function wheelPixels(delta: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return delta * LINE_PX;
  if (deltaMode === 2) return delta * pageHeight;
  return delta;
}

/**
 * Which way one wheel event moves: `x` for the table, `y` for the page, never
 * both, so a swipe that drifts doesn't wander. Shift with a plain mouse wheel
 * (which reports only `deltaY`) means sideways, as it does in every browser.
 */
export function splitWheel(deltaX: number, deltaY: number, shiftKey: boolean): { x: number; y: number } {
  if (shiftKey && deltaX === 0) return { x: deltaY, y: 0 };
  return Math.abs(deltaY) > Math.abs(deltaX) ? { x: 0, y: deltaY } : { x: deltaX, y: 0 };
}
