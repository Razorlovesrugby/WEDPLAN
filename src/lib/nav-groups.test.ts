import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_GROUPS, activeHref, activeTabId, matchLength, moreGroupsFor, navGroupsFor, tabsFor } from "./nav-groups";
import { DESIGN_TABS, GUESTS_TABS, REGISTRY_TABS, RUN_SHEET_TABS, TASKS_TABS } from "./nav-tabs";
import { PLANNER_NAV_HREFS } from "./planner-routes";

const PLANNER_DIR = join(process.cwd(), "src/app/(planner)");

/** Every planner page as a URL path, with dynamic segments filled in. */
function pageRoutes(dir = PLANNER_DIR): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return pageRoutes(path);
    if (entry.name !== "page.tsx") return [];
    const segments = relative(PLANNER_DIR, dir).split(sep).filter(Boolean);
    return [`/${segments.map((segment) => (segment.startsWith("[") ? "x" : segment)).join("/")}`];
  });
}

/** Pages deliberately outside the sidebar: the no-wedding-yet screen and the phone's group pages. */
const OUTSIDE_THE_SIDEBAR = new Set(["/setup", "/menu"]);

const hrefs = (groups: ReturnType<typeof navGroupsFor>) => groups.flatMap((group) => group.entries.map((e) => e.href));

describe("every planner page has a place in the sidebar", () => {
  const routes = pageRoutes();

  it("finds the pages", () => {
    expect(routes).toContain("/");
    expect(routes).toContain("/guests/x");
  });

  it("lights exactly one sidebar entry for every page", () => {
    for (const route of routes) {
      if ([...OUTSIDE_THE_SIDEBAR].some((outside) => route === outside || route.startsWith(`${outside}/`))) continue;
      expect(activeHref(route), `${route} isn't under any entry in src/lib/nav-groups.ts`).not.toBeNull();
    }
  });

  it("never lets two entries claim the same prefix, so the longest match is always one entry", () => {
    const prefixes = NAV_GROUPS.flatMap((group) => group.entries.flatMap((entry) => entry.matchPrefixes));
    expect(new Set(prefixes).size).toBe(prefixes.length);
  });

  it("only links to pages that exist", () => {
    for (const href of hrefs(navGroupsFor("couple"))) expect(routes, href).toContain(href);
  });
});

describe("which entry a path lights", () => {
  it.each([
    ["/", "/"],
    ["/calendar", "/lists"],
    ["/lists/x", "/lists"],
    ["/households/x", "/guests"],
    ["/guests/rank", "/guests"],
    ["/seating", "/seating"],
    ["/events/x/seating", "/seating"],
    ["/events/x/seating/print", "/seating"],
    ["/events", "/events"],
    ["/events/x", "/events"],
    ["/events/x/run-sheet", "/events"],
    ["/run-sheet", "/run-sheet"],
    ["/run-sheet/people", "/run-sheet"],
    ["/run-sheet/links", "/run-sheet/links"],
    ["/run-sheet/links/preview/x", "/run-sheet/links"],
    ["/run-sheet/links/print", "/run-sheet/links"],
    ["/questions", "/site"],
    ["/invitations/save-the-date", "/site"],
    ["/invitations", "/invitations"],
    ["/travel", "/site"],
    ["/site/attire", "/site"],
    ["/site/questions", "/inbox"],
    ["/inbox", "/inbox"],
    ["/gifts/claims", "/gifts"],
    ["/gifts/settings", "/gifts"],
    ["/settings/activity", "/settings"],
  ])("%s → %s", (path, expected) => {
    expect(activeHref(path)).toBe(expected);
  });

  it("doesn't treat a prefix of a word as a match", () => {
    expect(activeHref("/sitemap")).toBeNull();
  });
});

describe("the day's group (spec 56)", () => {
  it("lists Events, Seating, Run sheet, Day links, Shot list, On the day in working order", () => {
    const day = NAV_GROUPS.find((group) => group.id === "day")!;
    expect(day.entries.map((entry) => entry.label)).toEqual([
      "Events",
      "Seating",
      "Run sheet",
      "Day links",
      "Shot list",
      "On the day",
    ]);
  });

  it("gives a planner Seating but not Day links (spec 62 §4.5: Day links are couple only)", () => {
    const planner = hrefs(navGroupsFor("planner"));
    expect(planner).toContain("/seating");
    expect(planner).not.toContain("/run-sheet/links");
    expect(hrefs(navGroupsFor("couple"))).toContain("/run-sheet/links");
  });

  it("lets a planner reach the run sheet", () => {
    expect(hrefs(navGroupsFor("planner"))).toContain("/run-sheet");
  });
});

describe("the planner's sidebar", () => {
  it("is exactly the planner's allowed entries", () => {
    expect(new Set(hrefs(navGroupsFor("planner")))).toEqual(new Set(PLANNER_NAV_HREFS));
  });

  it("drops a group left with nothing in it", () => {
    const ids = navGroupsFor("planner").map((group) => group.id);
    expect(ids).not.toContain("guests");
    expect(ids).not.toContain("settings");
  });
});

describe("the phone tab bar (spec 48)", () => {
  it.each(["couple", "planner"] as const)("tabs plus More list exactly the sidebar's places (%s)", (viewer) => {
    const onTabs = tabsFor(viewer).map((tab) => tab.href);
    const inMore = hrefs(moreGroupsFor(viewer));
    expect([...onTabs, ...inMore].sort()).toEqual(hrefs(navGroupsFor(viewer)).sort());
    expect(new Set([...onTabs, ...inMore]).size).toBe(onTabs.length + inMore.length);
  });

  it("gives a couple Today, Tasks, Guests and Website, each going straight to its page", () => {
    expect(tabsFor("couple").map((tab) => [tab.label, tab.href])).toEqual([
      ["Today", "/"],
      ["Tasks", "/lists"],
      ["Guests", "/guests"],
      ["Website", "/site"],
    ]);
  });

  it("drops Website for a planner, who can't open it", () => {
    expect(tabsFor("planner").map((tab) => tab.label)).toEqual(["Today", "Tasks", "Guests"]);
  });

  it.each([
    ["/", "home"],
    ["/calendar", "tasks"],
    ["/households/x", "guests"],
    ["/travel", "site"],
    ["/budget", "more"],
    ["/site/questions", "more"],
    ["/events", "more"],
    ["/settings", "more"],
    ["/menu", "more"],
    ["/sitemap", null],
  ])("%s lights %s", (path, tab) => {
    expect(activeTabId(path, "couple")).toBe(tab);
  });
});

describe("section views", () => {
  const routes = pageRoutes();
  it.each([
    ["guests", GUESTS_TABS],
    ["tasks", TASKS_TABS],
    ["run sheet", RUN_SHEET_TABS],
    ["design", DESIGN_TABS],
    ["registry", REGISTRY_TABS],
  ] as const)("every %s view is a real page", (_name, tabs) => {
    for (const tab of tabs) {
      expect(routes, tab.href).toContain(tab.href);
      for (const prefix of tab.matchPrefixes ?? []) expect(routes, prefix).toContain(prefix);
    }
  });
});

describe("every Design tab uses the shared Design frame (spec 42 §5.3)", () => {
  // Registry links out to the registry's own Page & address screen, which stays under Registry (Q8).
  const LINKS_OUT = new Set(["/gifts/settings"]);
  const routes = DESIGN_TABS.flatMap((tab) => [tab.href, ...(tab.matchPrefixes ?? [])]).filter(
    (href) => !LINKS_OUT.has(href) && href !== "/site/history",
  );
  it.each(routes)("%s", (href) => {
    const file = join(PLANNER_DIR, href, "page.tsx");
    expect(readFileSync(file, "utf8"), `${href} must render inside <DesignFrame>`).toMatch(/<DesignFrame[\s>]/);
  });
});

describe("Design's sub-entries (spec 62 §4.5)", () => {
  const design = NAV_GROUPS.flatMap((group) => group.entries).find((entry) => entry.href === "/site")!;

  it("are today's eight Design tabs, in order", () => {
    expect(design.children?.map((child) => child.label)).toEqual([
      "Invitation",
      "Save the date",
      "Registry",
      "RSVP questions",
      "Theme",
      "Travel",
      "Photos",
      "Extras",
    ]);
  });

  it("stay out of the phone's More list: only the Design entry is there", () => {
    expect(hrefs(moreGroupsFor("couple"))).not.toContain("/site/theme");
  });
});

describe("matchLength", () => {
  it("lets a * stand for one segment", () => {
    expect(matchLength("/events/abc/seating", "/events/*/seating")).toBe("/events/abc/seating".length);
    expect(matchLength("/events/abc/seating/print", "/events/*/seating")).toBe("/events/abc/seating".length);
    expect(matchLength("/events/abc/run-sheet", "/events/*/seating")).toBe(0);
    expect(matchLength("/events/seating", "/events/*/seating")).toBe(0);
  });
});
