import { describe, expect, it } from "vitest";
import { stepDay } from "./day-nav";

const days = ["2027-02-19", "2027-02-20", "2027-02-22"];

describe("stepDay", () => {
  it("steps to the next and previous day that has a job, skipping empty days", () => {
    expect(stepDay(days, "2027-02-20", 1)).toBe("2027-02-22");
    expect(stepDay(days, "2027-02-20", -1)).toBe("2027-02-19");
  });
  it("stops at both ends", () => {
    expect(stepDay(days, "2027-02-19", -1)).toBeNull();
    expect(stepDay(days, "2027-02-22", 1)).toBeNull();
  });
  it("offers exactly the chooser's days when walked end to end", () => {
    const walked: string[] = [];
    let at: string | null = days[0] ?? null;
    while (at) {
      walked.push(at);
      at = stepDay(days, at, 1);
    }
    expect(walked).toEqual(days);
  });
  it("does nothing without a day, or a day not in the list", () => {
    expect(stepDay(days, null, 1)).toBeNull();
    expect(stepDay(days, "2027-03-01", 1)).toBeNull();
  });
});
