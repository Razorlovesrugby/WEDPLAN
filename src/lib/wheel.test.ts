import { describe, expect, it } from "vitest";
import { splitWheel, wheelPixels } from "./wheel";

describe("splitWheel", () => {
  it("sends a mostly vertical swipe to the page, dropping the drift", () => {
    expect(splitWheel(3, 40, false)).toEqual({ x: 0, y: 40 });
    expect(splitWheel(-3, -40, false)).toEqual({ x: 0, y: -40 });
  });
  it("sends a mostly sideways swipe to the table, dropping the drift", () => {
    expect(splitWheel(40, 3, false)).toEqual({ x: 40, y: 0 });
    expect(splitWheel(-100, 0, false)).toEqual({ x: -100, y: 0 });
  });
  it("treats Shift with a plain mouse wheel as sideways", () => {
    expect(splitWheel(0, 30, true)).toEqual({ x: 30, y: 0 });
  });
  it("keeps a Shift swipe that already reports sideways as it is", () => {
    expect(splitWheel(30, 0, true)).toEqual({ x: 30, y: 0 });
  });
  it("gives a tie to the table", () => {
    expect(splitWheel(10, 10, false)).toEqual({ x: 10, y: 0 });
  });
});

describe("wheelPixels", () => {
  it("passes pixels through and converts lines and pages", () => {
    expect(wheelPixels(30, 0, 800)).toBe(30);
    expect(wheelPixels(3, 1, 800)).toBe(48);
    expect(wheelPixels(-1, 2, 800)).toBe(-800);
  });
});
