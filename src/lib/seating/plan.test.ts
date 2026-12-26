import { describe, expect, it } from "vitest";
import {
  applyMoves,
  chairPositions,
  fitView,
  freeSpot,
  freeChairs,
  knownPlacements,
  nextTableLabel,
  normaliseDegrees,
  seatAtTable,
  swapPlacements,
  undoMoves,
  unseatedHouseholds,
  zoomView,
  type PlanGuest,
  type PlanTable,
  type Placement,
} from "./plan";

const table = (id: string, chairs: number, extra: Partial<PlanTable> = {}): PlanTable => ({
  id, label: id, shape: "round", chairs, x: 500, y: 500, rotation: 0, sortOrder: 0, ...extra,
});

describe("chairs and who fits", () => {
  const t1 = table("t1", 4);
  const placed: Placement[] = [{ guestId: "a", tableId: "t1", chair: 1 }];

  it("lists the free chairs in order", () => {
    expect(freeChairs(t1, placed)).toEqual([0, 2, 3]);
  });

  it("seats a household on the free chairs in order, or nobody", () => {
    expect(seatAtTable(["b", "c"], t1, placed)).toEqual([
      { guestId: "b", tableId: "t1", chair: 0 },
      { guestId: "c", tableId: "t1", chair: 2 },
    ]);
    expect(seatAtTable(["b", "c", "d", "e"], t1, placed)).toBeNull();
  });

  it("starts at the chair tapped and wraps round", () => {
    expect(seatAtTable(["b", "c"], t1, placed, 3)).toEqual([
      { guestId: "b", tableId: "t1", chair: 3 },
      { guestId: "c", tableId: "t1", chair: 0 },
    ]);
  });

  it("counts a moving guest's own chair as free", () => {
    expect(seatAtTable(["a"], t1, placed, 1)).toEqual([{ guestId: "a", tableId: "t1", chair: 1 }]);
  });

  it("moves, unseats and undoes", () => {
    const moves = [{ guestId: "a", tableId: "t2", chair: 0 }, { guestId: "b", tableId: "t1", chair: 0 }];
    const after = applyMoves(placed, moves);
    expect(after).toEqual([{ guestId: "a", tableId: "t2", chair: 0 }, { guestId: "b", tableId: "t1", chair: 0 }]);
    expect(applyMoves(after, undoMoves(placed, moves))).toEqual(placed);
    expect(applyMoves(after, [{ guestId: "a", tableId: null, chair: null }])).toEqual([{ guestId: "b", tableId: "t1", chair: 0 }]);
  });

  it("swaps two seated guests", () => {
    const two: Placement[] = [{ guestId: "a", tableId: "t1", chair: 1 }, { guestId: "b", tableId: "t2", chair: 5 }];
    expect(swapPlacements(two, "a", "b")).toEqual([{ guestId: "a", tableId: "t2", chair: 5 }, { guestId: "b", tableId: "t1", chair: 1 }]);
  });

  it("treats a chair whose guest is gone as empty", () => {
    const guests: PlanGuest[] = [{ id: "b", name: "B", householdId: "h", householdName: "H" }];
    expect(knownPlacements(placed, guests)).toEqual([]);
  });
});

describe("the unseated list", () => {
  const guests: PlanGuest[] = [
    { id: "1", name: "Sam Jones", householdId: "h2", householdName: "Joneses" },
    { id: "2", name: "Ana Jones", householdId: "h2", householdName: "Joneses" },
    { id: "3", name: "Chidi Okonkwo", householdId: "h1", householdName: "Adeyemis" },
  ];
  it("groups by household, by name, leaving out the seated", () => {
    const out = unseatedHouseholds(guests, [{ guestId: "2", tableId: "t", chair: 0 }]);
    expect(out.map((h) => [h.name, h.guests.map((g) => g.id)])).toEqual([["Adeyemis", ["3"]], ["Joneses", ["1"]]]);
  });
  it("searches names and households", () => {
    expect(unseatedHouseholds(guests, [], "chidi").map((h) => h.id)).toEqual(["h1"]);
    expect(unseatedHouseholds(guests, [], "jones")[0]!.guests).toHaveLength(2);
  });
});

describe("drawing", () => {
  it("puts round chairs evenly round, the first at the top", () => {
    const c = chairPositions(table("t", 4));
    expect(c).toHaveLength(4);
    expect(c[0]!.x).toBeCloseTo(500);
    expect(c[0]!.y).toBeLessThan(500);
    expect(c[2]!.y).toBeGreaterThan(500);
  });

  it("puts a rectangle's chairs on both long sides, a long table's on one", () => {
    const r = chairPositions(table("t", 5, { shape: "rect" }));
    expect(r.filter((p) => p.y < 500)).toHaveLength(3);
    expect(r.filter((p) => p.y > 500)).toHaveLength(2);
    expect(chairPositions(table("t", 6, { shape: "long" })).every((p) => p.y > 500)).toBe(true);
  });

  it("turns the chairs with the table", () => {
    const [first] = chairPositions(table("t", 4, { rotation: 90 }));
    expect(first!.x).toBeGreaterThan(500);
    expect(first!.y).toBeCloseTo(500);
  });

  it("labels the next table and normalises turns", () => {
    expect(nextTableLabel([table("a", 1, { label: "Table 2" }), table("b", 1, { label: "Top table" })])).toBe("Table 3");
    expect(nextTableLabel([])).toBe("Table 1");
    expect(normaliseDegrees(-15)).toBe(345);
    expect(normaliseDegrees(375)).toBe(15);
  });
});

describe("the view", () => {
  it("fits the room at the screen's aspect, centred", () => {
    const v = fitView(2000, 1500, 0.5);
    expect(v.h / v.w).toBeCloseTo(0.5);
    expect(v.w).toBeGreaterThanOrEqual(2200);
    expect(v.x + v.w / 2).toBeCloseTo(1000);
  });

  it("zooms about a point, keeping it in place", () => {
    const v = { x: 0, y: 0, w: 1000, h: 500 };
    const z = zoomView(v, { x: 250, y: 100 }, 2);
    expect(z.w).toBe(500);
    expect((250 - z.x) / z.w).toBeCloseTo((250 - v.x) / v.w);
    expect(zoomView(v, { x: 0, y: 0 }, 1000).w).toBe(100);
  });
});

describe("a new table's spot", () => {
  it("is the first clear grid point, else the middle", () => {
    expect(freeSpot([], { width: 2000, depth: 1500 })).toEqual({ x: 250, y: 250 });
    expect(freeSpot([{ x: 250, y: 250 }], { width: 2000, depth: 1500 })).toEqual({ x: 750, y: 250 });
    expect(freeSpot([{ x: 250, y: 250 }], { width: 400, depth: 400 })).toEqual({ x: 200, y: 200 });
  });
});
