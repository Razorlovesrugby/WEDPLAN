import { describe, expect, it } from "vitest";
import {
  boundsOf,
  changeBetween,
  clearSpot,
  DEPTH,
  edgeOf,
  fitView,
  freeSeats,
  inRows,
  nextFreeSeat,
  nextLabel,
  SEAT_R,
  seatCount,
  seatGuest,
  seatName,
  seatsOf,
  seatTogether,
  sizeOf,
  spreadSeats,
  unseatGuest,
  withInside,
  withTables,
  zoomAt,
  type Plan,
  type PlanTable,
  type Shape,
  type Sides,
} from "./plan";

const table = (id: string, shape: Shape, sides: Sides, more: Partial<PlanTable> = {}): PlanTable => ({
  id,
  label: id,
  shape,
  sides,
  length: 0,
  arm: 0,
  x: 0,
  y: 0,
  rotation: 0,
  ...more,
});
const at = (tableId: string, side: string, seat: number) => ({ tableId, side, seat });
/** The shortest way between two tables, chairs included. */
const gap = (a: PlanTable, b: PlanTable) => Math.min(...edgeOf(a).flatMap((p) => edgeOf(b).map((q) => Math.hypot(p.x - q.x, p.y - q.y))));
const plan = (tables: PlanTable[], seats: Plan["seats"] = {}): Plan => ({ tables, seats });

describe("where seats are", () => {
  it("has one spot per seat, each only once, for every shape", () => {
    const tables = [
      table("r", "round", { r: 9 }),
      table("l", "long", { a: 5, b: 3, y: 1, z: 1 }),
      table("u", "u", { lo: 5, to: 6, ro: 5, li: 3, ti: 2, ri: 4 }),
    ];
    for (const t of tables) {
      const spots = seatsOf(t);
      expect(spots).toHaveLength(seatCount(t));
      expect(new Set(spots.map((s) => `${s.side}${s.seat}`)).size).toBe(spots.length);
    }
  });

  it("never overlaps two chairs, or a chair and the table, on any U", () => {
    for (const to of [0, 1, 6, 9])
      for (const ti of [0, 1, 5])
        for (const lo of [0, 4, 8])
          for (const li of [0, 1, 7])
            for (const ri of [0, 3, 7]) {
              const t = table("u", "u", { lo, to, ro: lo, li, ti, ri });
              const { w, h } = sizeOf(t);
              const spots = seatsOf(t);
              spots.forEach((s, i) => {
                for (const other of spots.slice(0, i)) expect(Math.hypot(s.x - other.x, s.y - other.y)).toBeGreaterThanOrEqual(2 * SEAT_R);
                const outside = s.x <= -w / 2 - SEAT_R || s.x >= w / 2 + SEAT_R || s.y <= -h / 2 - SEAT_R;
                const inside = Math.abs(s.x) <= w / 2 - DEPTH - SEAT_R && s.y >= -h / 2 + DEPTH + SEAT_R;
                expect(outside || inside).toBe(true);
              });
            }
  });

  it("goes round a U's outside in order, so a household lands side by side", () => {
    const spots = seatsOf(table("u", "u", { lo: 2, to: 2, ro: 2, li: 0, ti: 0, ri: 0 }));
    expect(spots.map((s) => `${s.side}${s.seat}`)).toEqual(["lo1", "lo0", "to0", "to1", "ro0", "ro1"]);
  });

  it("turns seats with the table", () => {
    const [first] = seatsOf(table("l", "long", { a: 1, b: 0 }, { x: 100, y: 100, rotation: 90 }));
    expect(Math.round(first!.x)).toBe(172);
    expect(Math.round(first!.y)).toBe(100);
  });
});

describe("table size", () => {
  it("is never smaller than its seats need, and keeps a bigger size asked for", () => {
    expect(sizeOf(table("l", "long", { a: 6, b: 2 }, { length: 100 })).w).toBe(360);
    expect(sizeOf(table("l", "long", { a: 2, b: 2 }, { length: 500 })).w).toBe(500);
    expect(sizeOf(table("r", "round", { r: 8 })).w).toBe(150);
  });

  it("fits a U's end table between side tables that run the whole way", () => {
    // Two sides of 8 outside and 6 inside, and 5 across the end.
    const u = table("u", "u", { lo: 8, to: 5, ro: 8, li: 6, ti: 0, ri: 6 });
    expect(sizeOf(u)).toEqual({ w: 340, h: 480 });
    const lowest = (side: string) => Math.max(...seatsOf(u).filter((s) => s.side === side).map((s) => s.y));
    const highest = (side: string) => Math.min(...seatsOf(u).filter((s) => s.side === side).map((s) => s.y));
    expect(highest("lo")).toBe(-210); // beside the end table, right up to the corner
    expect(highest("li")).toBeGreaterThan(-240 + DEPTH);
    expect(lowest("li")).toBeLessThan(240);
  });

  it("names a U's seats by which of its three tables they are at", () => {
    const u = table("Table 2", "u", { lo: 2, to: 3, ro: 1, li: 2, ti: 0, ri: 1 });
    expect(seatName(u, { side: "lo", seat: 1 })).toBe("Table 2 left, seat 1");
    expect(seatName(u, { side: "li", seat: 0 })).toBe("Table 2 left, seat 3");
    expect(seatName(u, { side: "to", seat: 2 })).toBe("Table 2 end, seat 3");
    expect(seatName({ ...u, rotation: 180 }, { side: "lo", seat: 1 })).toBe("Table 2 right, seat 1");
    expect(seatName({ ...u, rotation: 90 }, { side: "lo", seat: 1 })).toBe("Table 2 top, seat 1");
    // The name says where it is.
    expect(seatsOf({ ...u, rotation: 90 }).find((s) => s.side === "lo")!.y).toBeLessThan(0);
    expect(seatName(table("Table 1", "round", { r: 4 }), { side: "r", seat: 3 })).toBe("Table 1, seat 4");
  });
});

describe("spreading seats on a new table", () => {
  it("adds up to the number asked for", () => {
    for (let total = 10; total <= 100; total += 1) {
      for (const both of [true, false]) {
        const sides = spreadSeats("u", total, both);
        expect(Object.values(sides).reduce((a, b) => a + b, 0)).toBe(total);
        expect(Math.max(...Object.values(sides))).toBeLessThanOrEqual(60);
      }
      expect(seatCount(table("l", "long", spreadSeats("long", total, false)))).toBe(total);
    }
  });

  it("puts nobody inside a U unless asked", () => {
    expect(spreadSeats("u", 20, false)).toMatchObject({ li: 0, ti: 0, ri: 0 });
    expect(spreadSeats("u", 20, true).li).toBeGreaterThan(0);
  });

  it("fills and clears a U's inside without making the table bigger", () => {
    const outside = table("u", "u", { lo: 5, to: 6, ro: 5, li: 0, ti: 0, ri: 0 });
    const both = withInside(outside, true);
    expect(both.sides.li).toBeGreaterThan(0);
    expect(sizeOf(both).h).toBe(sizeOf(outside).h);
    expect(sizeOf(both).w).toBe(sizeOf(outside).w);
    expect(withInside(both, false).sides).toEqual(outside.sides);
  });
});

describe("seating people", () => {
  const t1 = table("t1", "round", { r: 4 });
  const t2 = table("t2", "round", { r: 3 });

  it("swaps two seated guests", () => {
    const out = seatGuest(plan([t1, t2], { a: at("t1", "r", 0), b: at("t2", "r", 1) }), "a", at("t2", "r", 1));
    expect(out.seats).toEqual({ a: at("t2", "r", 1), b: at("t1", "r", 0) });
    expect(out).toMatchObject({ displaced: "b", swapped: true });
  });

  it("sends someone back to the list when a guest from the list takes their seat", () => {
    const out = seatGuest(plan([t1], { b: at("t1", "r", 1) }), "a", at("t1", "r", 1));
    expect(out.seats).toEqual({ a: at("t1", "r", 1) });
    expect(out).toMatchObject({ displaced: "b", swapped: false });
  });

  it("seats a household on the empty seats from the one clicked, going round", () => {
    const next = seatTogether(plan([t1], { x: at("t1", "r", 0) }), ["a", "b"], t1, { side: "r", seat: 3 });
    expect(next?.seats).toMatchObject({ x: at("t1", "r", 0), a: at("t1", "r", 3), b: at("t1", "r", 1) });
  });

  it("seats nobody when a household doesn't fit", () => {
    expect(seatTogether(plan([t2], { x: at("t2", "r", 0) }), ["a", "b", "c"], t2, null)).toBeNull();
  });

  it("finds the next empty seat, and none when full", () => {
    const some = plan([t2], { a: at("t2", "r", 2), b: at("t2", "r", 0) });
    expect(nextFreeSeat(some, at("t2", "r", 2))).toEqual(at("t2", "r", 1));
    expect(nextFreeSeat(seatGuest(some, "c", at("t2", "r", 1)), at("t2", "r", 1))).toBeNull();
    expect(freeSeats(some, t2)).toHaveLength(1);
  });

  it("unseats only those whose seat or table is gone", () => {
    const before = plan([t1, t2], { a: at("t1", "r", 3), b: at("t1", "r", 0), c: at("t2", "r", 0) });
    const { plan: after, unseated } = withTables(before, [{ ...t1, sides: { r: 3 } }]);
    expect(after.seats).toEqual({ b: at("t1", "r", 0) });
    expect(unseated.sort()).toEqual(["a", "c"]);
  });
});

describe("what gets saved", () => {
  const t1 = table("t1", "round", { r: 4 });
  const before = plan([t1, table("t2", "long", { a: 2, b: 0 })], { a: at("t1", "r", 0), b: at("t2", "a", 1) });

  it("is nothing when nothing changed, however it is written", () => {
    expect(changeBetween(before, { tables: [...before.tables], seats: { ...before.seats } })).toBeNull();
    expect(changeBetween(before, { ...before, tables: [t1, table("t2", "long", { a: 2 })] })).toBeNull();
  });

  it("is only the difference", () => {
    expect(changeBetween(before, seatGuest(before, "a", at("t1", "r", 2)))).toEqual({
      deleteTables: [],
      tables: [],
      unseat: [],
      seat: [{ guestId: "a", ...at("t1", "r", 2) }],
    });
    expect(changeBetween(before, unseatGuest(before, "a"))).toMatchObject({ unseat: ["a"], seat: [], tables: [] });
  });

  it("undoes deleting a table by bringing back the table and its guests", () => {
    const { plan: after } = withTables(before, [t1]);
    expect(changeBetween(before, after)).toMatchObject({ deleteTables: ["t2"], unseat: ["b"] });
    expect(changeBetween(after, before)).toMatchObject({ deleteTables: [], tables: [{ id: "t2" }], seat: [{ guestId: "b", tableId: "t2" }] });
  });
});

describe("placing tables", () => {
  const near = table("near", "round", { r: 8 });

  it("puts a new table where nothing overlaps", () => {
    const spot = clearSpot(table("new", "u", { lo: 5, to: 6, ro: 5 }), [near], { x: 10, y: 10 });
    expect(gap(table("new", "u", { lo: 5, to: 6, ro: 5 }, spot), near)).toBeGreaterThan(60);
    expect(clearSpot(near, [], { x: 12, y: -30 })).toEqual({ x: 0, y: -50 });
  });

  it("lays several out in rows under the rest, none touching", () => {
    const many = Array.from({ length: 6 }, (_, i) => table(`n${i}`, "round", { r: 8 }));
    const placed = inRows(many, [near]);
    const all = [near, ...placed];
    for (const t of placed) {
      for (const other of all) if (other !== t) expect(gap(t, other)).toBeGreaterThan(60);
      expect(boundsOf([t])!.top).toBeGreaterThan(boundsOf([near])!.bottom);
    }
    expect(inRows(many, [])).toHaveLength(6);
  });

  it("names a new table with the first free number", () => {
    expect(nextLabel([table("a", "round", { r: 1 }, { label: "Table 1" }), table("b", "round", { r: 1 }, { label: "Table 3" })])).toBe("Table 2");
  });
});

describe("the view", () => {
  it("fits everything on screen", () => {
    const tables = [table("a", "round", { r: 8 }), table("b", "round", { r: 8 }, { x: 3000, y: 2000 })];
    const view = fitView(tables, 800, 600);
    const box = boundsOf(tables)!;
    expect(box.left * view.k + view.x).toBeGreaterThanOrEqual(0);
    expect(box.right * view.k + view.x).toBeLessThanOrEqual(800);
    expect(box.top * view.k + view.y).toBeGreaterThanOrEqual(0);
    expect(box.bottom * view.k + view.y).toBeLessThanOrEqual(600);
  });

  it("zooms about the pointer", () => {
    const view = zoomAt({ x: 10, y: 20, k: 1 }, 2, { x: 100, y: 100 });
    expect((100 - view.x) / view.k).toBeCloseTo(90);
    expect((100 - view.y) / view.k).toBeCloseTo(80);
  });
});
