import { describe, expect, it } from "vitest";
import { breadcrumbFor } from "./breadcrumb";

const trail = (path: string, titles?: Record<string, string>) =>
  breadcrumbFor(path, titles).map((crumb) => (crumb.href === null ? crumb.label : `${crumb.label} (${crumb.href})`));

describe("breadcrumbFor", () => {
  it("is just Home on Today", () => {
    expect(breadcrumbFor("/")).toEqual([{ label: "Home", href: null }]);
  });

  it("names a section's top page as the current page", () => {
    expect(trail("/guests")).toEqual(["Home (/)", "Guest list"]);
    expect(trail("/budget")).toEqual(["Home (/)", "Budget"]);
  });

  it("uses the title a detail page passes", () => {
    expect(trail("/guests/abc", { "/guests/abc": "Ana Reyes" })).toEqual(["Home (/)", "Guest list (/guests)", "Ana Reyes"]);
    expect(trail("/households/7f9c2f1e-0000-4000-8000-000000000000", { "/households/7f9c2f1e-0000-4000-8000-000000000000": "The Reyes family" })).toEqual([
      "Home (/)",
      "Guest list (/guests)",
      "The Reyes family",
    ]);
  });

  it("falls back to Details for an id with no title", () => {
    expect(trail("/vendors/12")).toEqual(["Home (/)", "Vendors (/vendors)", "Details"]);
  });

  it("names a section's tab for its own page", () => {
    expect(trail("/guests/rank")).toEqual(["Home (/)", "Guest list (/guests)", "Ranking"]);
    expect(trail("/calendar")).toEqual(["Home (/)", "Tasks (/lists)", "Calendar"]);
    expect(trail("/site/theme")).toEqual(["Home (/)", "Design (/site)", "Theme"]);
    expect(trail("/site/songs")).toEqual(["Home (/)", "Design (/site)", "Extras"]);
  });

  it("puts the Design page itself under Design", () => {
    expect(trail("/site")).toEqual(["Home (/)", "Design"]);
  });

  it("puts every event's plan under Seating without saying it twice", () => {
    expect(trail("/events/e1/seating")).toEqual(["Home (/)", "Seating"]);
    expect(trail("/events/e1/seating", { "/events/e1/seating": "Reception" })).toEqual(["Home (/)", "Seating (/seating)", "Reception"]);
  });

  it("keeps an event's run sheet under Events", () => {
    expect(trail("/events/e1/run-sheet")).toEqual(["Home (/)", "Events (/events)", "Run sheet"]);
  });

  it("puts Day links under Day links, not the run sheet", () => {
    expect(trail("/run-sheet/links")).toEqual(["Home (/)", "Day links"]);
    expect(trail("/run-sheet/people")).toEqual(["Home (/)", "Run sheet (/run-sheet)", "Who's doing what"]);
  });

  it("ignores a trailing slash and copes with a path no entry owns", () => {
    expect(trail("/guests/")).toEqual(["Home (/)", "Guest list"]);
    expect(trail("/setup")).toEqual(["Home (/)", "Setup"]);
  });
});
