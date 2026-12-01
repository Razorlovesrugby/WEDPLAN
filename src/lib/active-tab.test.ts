import { describe, expect, it } from "vitest";
import { activeTabHref } from "./active-tab";
import { DESIGN_TABS, TASKS_TABS } from "./nav-tabs";

describe("activeTabHref", () => {
  it("lights the tab whose route the path is under", () => {
    expect(activeTabHref(TASKS_TABS, "/board")).toBe("/board");
    expect(activeTabHref(TASKS_TABS, "/lists")).toBe("/lists");
  });
  it("lets the longest prefix win", () => {
    expect(activeTabHref(DESIGN_TABS, "/site/theme")).toBe("/site/theme");
    expect(activeTabHref(DESIGN_TABS, "/site")).toBe("/site");
    expect(activeTabHref(DESIGN_TABS, "/site/songs")).toBe("/site/extras");
    expect(activeTabHref(DESIGN_TABS, "/site/history")).toBe("/site");
  });
  it("is undefined when nothing matches, and never matches half a word", () => {
    expect(activeTabHref(TASKS_TABS, "/budget")).toBeUndefined();
    expect(activeTabHref(TASKS_TABS, "/boardroom")).toBeUndefined();
  });
});
