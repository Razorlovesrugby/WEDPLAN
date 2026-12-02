import { describe, expect, it } from "vitest";
import { peopleWithoutLink } from "./day-link-prompt";

const who = (key: string, type: "person" | "vendor" | "guest" | "collaborator" = "person") => ({ key: key as never, type });

describe("peopleWithoutLink", () => {
  it("is zero when there are no jobs", () => {
    expect(peopleWithoutLink([], {})).toBe(0);
  });

  it("counts each person once, however many jobs they have", () => {
    const items = [{ assignees: [who("person:a"), who("vendor:b")] }, { assignees: [who("person:a")] }];
    expect(peopleWithoutLink(items, {})).toBe(2);
  });

  it("leaves out people who already have a link, made or opened", () => {
    const items = [{ assignees: [who("person:a"), who("person:b"), who("person:c")] }];
    expect(peopleWithoutLink(items, { "person:a": "made", "person:b": "opened" })).toBe(1);
  });

  it("is zero when everyone has a link", () => {
    expect(peopleWithoutLink([{ assignees: [who("person:a")] }], { "person:a": "made" })).toBe(0);
  });

  it("never counts a collaborator, who has a login", () => {
    expect(peopleWithoutLink([{ assignees: [who("collaborator:z", "collaborator")] }], {})).toBe(0);
  });

  it("ignores a job nobody is on", () => {
    expect(peopleWithoutLink([{ assignees: [] }], {})).toBe(0);
  });
});
