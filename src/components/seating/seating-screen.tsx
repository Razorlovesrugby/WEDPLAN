"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  changeBetween,
  clearSpot,
  fitView,
  freeSeats,
  inRows,
  nextFreeSeat,
  nextLabel,
  seatCount,
  seatGuest,
  seatsOf,
  seatTogether,
  spreadSeats,
  unseatGuest,
  withTables,
  zoomAt,
  type Plan,
  type PlanTable,
  type Seat,
  type View,
} from "@/lib/seating/plan";
import { isTypingTarget, undoRedoFor } from "@/lib/shortcuts";
import { reloadSeating, saveSeating } from "@/server/actions/seating";
import type { SeatingData } from "@/server/queries/seating";
import { Floor, type Step } from "./floor";
import { GuestsPanel } from "./guests-panel";
import { SeatPopup } from "./seat-popup";
import { AddTables, EditTable, type NewTables } from "./tables-panel";

const UNDO_STEPS = 60;
/** A page the browser restored from memory may be older than this; then it reads the plan again. */
const STALE_MS = 30_000;
const POPUP_W = 296;
const MESSAGE_MS = 5000;

/**
 * The seating plan (spec 75): Tables to lay them out, Seats to fill them.
 *
 * The plan lives here. A change shows at once and `apply` saves the difference
 * with one server action; undo is the same thing with an older plan. Nothing
 * polls and nothing retries: a failed save reloads the plan once.
 */
export function SeatingScreen({ eventId, eventName, initial }: { eventId: string; eventName: string; initial: SeatingData }) {
  const [plan, setPlan] = useState<Plan>(initial.plan);
  const [guests, setGuests] = useState(initial.guests);
  const [waiting, setWaiting] = useState(initial.waiting);
  const [past, setPast] = useState<readonly Plan[]>([]);
  const [step, setStep] = useState<Step>(initial.plan.tables.length > 0 ? "seats" : "tables");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Guests picked up, waiting for a seat to be clicked. */
  const [held, setHeld] = useState<readonly string[]>([]);
  const [picked, setPicked] = useState<Seat | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");

  /** One message at a time, and clicks go through it: the app's toasts stack up over the floor and block it. */
  const [message, setMessage] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), MESSAGE_MS);
    return () => clearTimeout(timer);
  }, [message]);
  const say = (text: string) => setMessage({ text });

  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View | null>(null);

  // What is on screen right now, for a save that finishes after more changes.
  const current = useRef(plan);
  const pending = useRef(0);
  /** Counts changes, so a reload that was overtaken by one is thrown away. */
  const changes = useRef(0);
  /** The plan before the first save that failed. */
  const rollback = useRef<Plan | null>(null);

  const guestById = useMemo(() => new Map(guests.map((guest) => [guest.id, guest])), [guests]);
  const nameOf = (guestId: string) => guestById.get(guestId)?.name ?? "They";

  const show = useCallback((next: Plan) => {
    current.current = next;
    setPlan(next);
  }, []);

  const reload = useCallback(async (): Promise<boolean> => {
    const at = changes.current;
    const result = await reloadSeating(eventId).catch(() => null);
    if (!result?.ok) return false;
    if (pending.current > 0 || changes.current !== at) return true;
    if (changeBetween(current.current, result.data.plan)) {
      show(result.data.plan);
      setPast([]);
      setHeld([]);
      setPicked(null);
    }
    setGuests(result.data.guests);
    setWaiting(result.data.waiting);
    return true;
  }, [eventId, show]);

  async function save(before: Plan, after: Plan) {
    const change = changeBetween(before, after);
    if (!change) return;
    changes.current += 1;
    pending.current += 1;
    setSaving("saving");
    const result = await saveSeating(eventId, change).catch(() => null);
    pending.current -= 1;
    if (!result?.ok) {
      rollback.current ??= before;
      say(`${result?.error ?? "Couldn't reach the server."} That change wasn't saved.`);
    }
    if (pending.current > 0) return;
    const undoTo = rollback.current;
    rollback.current = null;
    setSaving(undoTo ? "idle" : "saved");
    if (!undoTo) return;
    // Something failed: show what the database has, or failing that what was here before.
    setPast([]);
    setHeld([]);
    setPicked(null);
    if (!(await reload())) show(undoTo);
  }

  function apply(next: Plan) {
    const before = current.current;
    if (!changeBetween(before, next)) return;
    setPast((was) => [...was.slice(1 - UNDO_STEPS), before]);
    show(next);
    void save(before, next);
  }

  function undo() {
    const back = past[past.length - 1];
    if (!back) return;
    const before = current.current;
    setPast(past.slice(0, -1));
    setMessage(null);
    setHeld([]);
    setPicked(null);
    show(back);
    void save(before, back);
  }

  // Fill the space, and show the whole plan the first time its size is known.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const next = { width: el.clientWidth, height: el.clientHeight };
      setSize((was) => (was.width === next.width && was.height === next.height ? was : next));
      setView((was) => was ?? (next.width > 0 ? fitView(current.current.tables, next.width, next.height) : null));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (Date.now() - initial.readAt > STALE_MS) void reload();
    const onVisible = () => {
      if (document.visibilityState === "visible" && pending.current === 0) void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [initial.readAt, reload]);

  // ------------------------------------------------------------------ Tables

  const selected = plan.tables.find((table) => table.id === selectedId) ?? null;

  /** Saves changed tables, and says who lost their seat. */
  function changeTables(tables: readonly PlanTable[], note = "") {
    const { plan: next, unseated } = withTables(current.current, tables);
    apply(next);
    const names = unseated.length > 3 ? `${unseated.length} guests` : unseated.map(nameOf).join(", ");
    const text = [note, names ? `${names} went back to the list.` : ""].filter(Boolean).join(" ");
    if (text) say(text);
  }

  const editTable = (table: PlanTable) => changeTables(current.current.tables.map((was) => (was.id === table.id ? table : was)));

  function addTables({ shape, count, seats, both }: NewTables) {
    const tables = [...current.current.tables];
    const added: PlanTable[] = [];
    for (let i = 0; i < count; i += 1) {
      const label = nextLabel([...tables, ...added]);
      added.push({ id: crypto.randomUUID(), label, shape, sides: spreadSeats(shape, seats, both), length: 0, arm: 0, x: 0, y: 0, rotation: 0 });
    }
    const middle = view ? { x: (size.width / 2 - view.x) / view.k, y: (size.height / 2 - view.y) / view.k } : { x: 0, y: 0 };
    const placed = count > 1 ? inRows(added, tables) : added.map((table) => ({ ...table, ...clearSpot(table, tables, middle) }));
    const all = [...tables, ...placed];
    changeTables(all);
    if (count === 1) setSelectedId(placed[0]!.id);
    setView(fitView(all, size.width, size.height));
  }

  function copyTable(table: PlanTable) {
    const tables = current.current.tables;
    const copy = { ...table, id: crypto.randomUUID(), label: nextLabel(tables) };
    changeTables([...tables, { ...copy, ...clearSpot(copy, tables, table) }]);
    setSelectedId(copy.id);
  }

  function deleteTable(table: PlanTable) {
    setSelectedId(null);
    changeTables(
      current.current.tables.filter((was) => was.id !== table.id),
      `${table.label} deleted.`,
    );
  }

  // ------------------------------------------------------------------- Seats

  function putHeld(tableId: string, seat: Seat | null) {
    const table = plan.tables.find((t) => t.id === tableId);
    if (!table) return;
    if (held.length > 1) {
      const next = seatTogether(plan, held, table, seat);
      if (!next) {
        const free = freeSeats(plan, table).length;
        say(`${table.label} has ${free || "no"} free ${free === 1 ? "seat" : "seats"}, and you need ${held.length}. No one was moved.`);
        return;
      }
      setHeld([]);
      apply(next);
      return;
    }
    const spot = seat ?? freeSeats(plan, table)[0];
    if (!spot) {
      say(`${table.label} is full. Click a person to swap.`);
      return;
    }
    const guestId = held[0]!;
    const { displaced, swapped, ...next } = seatGuest(plan, guestId, { tableId, side: spot.side, seat: spot.seat });
    setHeld([]);
    apply(next);
    if (displaced) say(swapped ? `${nameOf(guestId)} and ${nameOf(displaced)} swapped seats.` : `${nameOf(displaced)} went back to the list.`);
  }

  const samePick = (seat: Seat) => picked !== null && picked.tableId === seat.tableId && picked.side === seat.side && picked.seat === seat.seat;

  function clickSeat(seat: Seat) {
    if (held.length > 0) putHeld(seat.tableId, seat);
    else setPicked(samePick(seat) ? null : seat);
  }

  function clickTable(tableId: string) {
    if (step === "tables") {
      setSelectedId(tableId);
      return;
    }
    if (held.length > 0) {
      putHeld(tableId, null);
      return;
    }
    const table = plan.tables.find((t) => t.id === tableId);
    const free = table && freeSeats(plan, table)[0];
    if (free) setPicked({ tableId, side: free.side, seat: free.seat });
    else if (table) say(`${table.label} is full.`);
  }

  const pickedTable = picked ? (plan.tables.find((table) => table.id === picked.tableId) ?? null) : null;
  const pickedSpots = pickedTable ? seatsOf(pickedTable) : [];
  const pickedIndex = picked ? pickedSpots.findIndex((spot) => spot.side === picked.side && spot.seat === picked.seat) : -1;
  const pickedSpot = pickedSpots[pickedIndex];
  const pickedGuest = picked
    ? (guests.find((guest) => {
        const seat = plan.seats[guest.id];
        return seat !== undefined && samePick(seat);
      }) ?? null)
    : null;

  function seatPicked(guestId: string) {
    if (!picked) return;
    const { tables, seats } = seatGuest(plan, guestId, picked);
    const next = { tables, seats };
    apply(next);
    // Keep going round the table until it is full or closed.
    const after = nextFreeSeat(next, picked);
    setPicked(after);
    if (!after && pickedTable) say(`${pickedTable.label} is full.`);
  }

  function removePicked() {
    if (!pickedGuest) return;
    setPicked(null);
    apply(unseatGuest(plan, pickedGuest.id));
    say(pickedGuest.problem ? `${pickedGuest.name} is off the plan.` : `${pickedGuest.name} is back on the list.`);
  }

  // ----------------------------------------------------------------- Screen

  function goTo(next: Step) {
    setStep(next);
    setSelectedId(null);
    setHeld([]);
    setPicked(null);
  }

  function letGo() {
    setHeld([]);
    setPicked(null);
    setSelectedId(null);
  }
  const closePopup = useCallback(() => setPicked(null), []);

  function onKey(event: KeyboardEvent) {
    const typing = isTypingTarget(event.target as HTMLElement | null);
    if (event.key === "Escape") letGo();
    else if (undoRedoFor(event, typing) === "undo") {
      event.preventDefault();
      undo();
    } else if (!typing && (event.key === "Delete" || event.key === "Backspace")) {
      if (pickedGuest) removePicked();
      else if (step === "tables" && selected) deleteTable(selected);
    }
  }
  // One listener for the screen's life, always running the latest handler.
  const keyHandler = useRef(onKey);
  useEffect(() => {
    keyHandler.current = onKey;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keyHandler.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const seatedCount = guests.filter((guest) => plan.seats[guest.id]).length;
  const problems = guests.filter((guest) => guest.problem && plan.seats[guest.id]).length;
  const coming = guests.filter((guest) => !guest.problem).length;
  const chairs = plan.tables.reduce((sum, table) => sum + seatCount(table), 0);

  // Beside the seat, on whichever side has room.
  const popupAt = () => {
    if (!pickedSpot || !view) return undefined;
    const x = pickedSpot.x * view.k + view.x;
    const y = pickedSpot.y * view.k + view.y;
    const off = 30 * view.k + 8;
    const left = x + off + POPUP_W < size.width - 8 ? x + off : x - off - POPUP_W;
    const height = pickedGuest ? 170 : 370;
    return { left: Math.min(Math.max(8, left), Math.max(8, size.width - POPUP_W - 8)), top: Math.max(8, Math.min(size.height - height - 8, y - 60)), width: POPUP_W };
  };

  const zoom = (factor: number) => {
    setPicked(null);
    setView((v) => v && zoomAt(v, factor, { x: size.width / 2, y: size.height / 2 }));
  };
  const round = "flex h-11 min-w-11 items-center justify-center rounded-full border border-app-line bg-app-surface px-3 font-medium hover:bg-app-fill";

  return (
    // The panel's height less its 56px header, 8px margins and border; on a phone, the space between the bars.
    <div className="-mx-4 -my-5 flex h-[calc(100dvh-9.5rem-env(safe-area-inset-bottom,0px))] min-h-[30rem] flex-col text-sm text-app-ink md:m-0 md:h-[calc(100dvh-1rem-3.5rem-2px)] md:min-h-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-app-line px-4 py-2 md:px-6 md:pb-3 md:pt-0">
        <h1 id="page-title" className="font-app-title text-[30px] font-normal leading-9 tracking-[-0.01em]">
          Seating
        </h1>
        <div role="group" aria-label="Step" className="flex rounded-full bg-app-fill p-1">
          {(["tables", "seats"] as const).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={step === value}
              onClick={() => goTo(value)}
              className={`min-h-10 rounded-full px-5 font-medium ${step === value ? "bg-app-primary text-white" : ""}`}
            >
              {value === "tables" ? "Tables" : "Seats"}
            </button>
          ))}
        </div>
        <button type="button" className="btn min-h-11" disabled={past.length === 0} onClick={undo}>
          Undo
        </button>
        <p className="text-app-muted md:ml-auto">
          {eventName} · {seatedCount - problems} of {coming} seated · {chairs} seats
          {problems > 0 ? <span className="font-medium text-[#b4560b]"> · {problems} seated but not coming</span> : null}
          <span role="status" className="ml-2 inline-block min-w-14">
            {saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : ""}
          </span>
        </p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col-reverse md:flex-row">
        <aside
          aria-label={step === "tables" ? "Tables" : "Guests"}
          className="h-[42%] shrink-0 overflow-y-auto border-app-line bg-app-surface max-md:border-t md:h-auto md:w-[300px] md:border-r"
        >
          {step === "seats" ? (
            <GuestsPanel
              plan={plan}
              guests={guests}
              waiting={waiting}
              held={held}
              onHousehold={(ids) => {
                setPicked(null);
                setHeld(ids);
              }}
              onGuest={(guest) => {
                const seat = plan.seats[guest.id];
                if (!seat) {
                  setPicked(null);
                  setHeld(held.length === 1 && held[0] === guest.id ? [] : [guest.id]);
                  return;
                }
                // Seated already: show them on the plan.
                const table = plan.tables.find((t) => t.id === seat.tableId);
                const spot = table && seatsOf(table).find((s) => s.side === seat.side && s.seat === seat.seat);
                setHeld([]);
                setPicked(seat);
                if (spot) setView((v) => v && { ...v, x: size.width / 2 - spot.x * v.k, y: size.height / 2 - spot.y * v.k });
              }}
            />
          ) : selected ? (
            <EditTable
              key={selected.id}
              table={selected}
              onChange={editTable}
              onCopy={() => copyTable(selected)}
              onDelete={() => deleteTable(selected)}
              onDone={() => setSelectedId(null)}
            />
          ) : (
            <AddTables onAdd={addTables} />
          )}
        </aside>

        <div ref={stage} className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-app-canvas">
          {view ? (
            <Floor
              step={step}
              plan={plan}
              guests={guestById}
              selectedId={selectedId}
              held={held}
              picked={picked}
              view={view}
              setView={setView}
              onSeat={clickSeat}
              onTable={clickTable}
              onFloor={() => (step === "tables" ? setSelectedId(null) : setPicked(null))}
              onPan={closePopup}
              onMoveTable={(id, x, y) => changeTables(current.current.tables.map((table) => (table.id === id ? { ...table, x, y } : table)))}
            />
          ) : null}

          {plan.tables.length === 0 ? (
            <p className="pointer-events-none absolute inset-x-6 top-1/3 text-center text-base text-app-muted">
              {step === "tables" ? "No tables yet. Pick a shape and add your first one." : "No tables yet. Go to Tables to add some."}
            </p>
          ) : null}

          {held.length > 0 ? (
            <div className="absolute left-1/2 top-3 flex w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-app-primary py-1 pl-5 pr-1 text-white shadow-[var(--app-shadow-float)]">
              <span className="truncate">
                {plan.seats[held[0]!] ? "Moving" : "Seating"}{" "}
                <strong className="font-semibold">
                  {held.length > 1 ? `${guestById.get(held[0]!)?.householdName ?? "household"} (${held.length})` : nameOf(held[0]!)}
                </strong>
                : click a seat
              </span>
              <button type="button" className="min-h-10 shrink-0 rounded-full bg-white px-4 font-medium text-app-ink" onClick={() => setHeld([])}>
                Cancel
              </button>
            </div>
          ) : null}

          <p role="status" className="pointer-events-none absolute inset-x-3 bottom-[4.25rem] flex justify-center">
            {message ? <span className="rounded-xl bg-app-ink px-4 py-2.5 text-white shadow-[var(--app-shadow-float)]">{message.text}</span> : null}
          </p>

          <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
            <button type="button" className={round} aria-label="Zoom out" onClick={() => zoom(0.8)}>
              −
            </button>
            <button type="button" className={round} aria-label="Zoom in" onClick={() => zoom(1.25)}>
              +
            </button>
            <button
              type="button"
              className={round}
              onClick={() => {
                setPicked(null);
                setView(fitView(plan.tables, size.width, size.height));
              }}
            >
              Fit
            </button>
            <span className="ml-2 text-app-muted max-md:hidden">1 square = 1 m</span>
          </div>

          {picked && pickedTable && pickedSpot ? (
            <div
              role="dialog"
              aria-label="Seat"
              style={popupAt()}
              className="z-30 rounded-2xl border border-app-line bg-app-surface shadow-[var(--app-shadow-float)] max-md:fixed max-md:!inset-x-2 max-md:!bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] max-md:!top-auto max-md:!w-auto md:absolute"
            >
              <SeatPopup
                title={`${pickedTable.label}, seat ${pickedIndex + 1}`}
                tableId={pickedTable.id}
                guest={pickedGuest}
                guests={guests}
                plan={plan}
                onPick={seatPicked}
                onMove={() => {
                  if (pickedGuest) setHeld([pickedGuest.id]);
                  setPicked(null);
                }}
                onRemove={removePicked}
                onClose={closePopup}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
