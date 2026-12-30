import { describe, expect, it } from "vitest";
import { fmtTime, otherDay, personInitials } from "./format";

describe("day link formatting", () => {
  it("makes initials from a name, leaving out anything in brackets", () => {
    expect(personInitials("Mere (planner)")).toBe("M");
    expect(personInitials("Nan Walker")).toBe("NW");
    expect(personInitials("Bloom & Vine Florist")).toBe("BV");
    expect(personInitials("")).toBe("?");
  });

  it("shows times and days in the wedding's timezone", () => {
    expect(fmtTime("2027-03-06T00:58:00Z", "Pacific/Auckland")).toMatch(/^1:58/);
    expect(otherDay("2027-03-06T10:30:00Z", "2027-03-05T12:00:00Z", "Pacific/Auckland")).toBeNull();
    expect(otherDay("2027-03-07T01:00:00Z", "2027-03-06T01:00:00Z", "Pacific/Auckland")).toMatch(/Sun/);
  });
});
