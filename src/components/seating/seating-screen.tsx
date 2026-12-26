"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  applyMoves,
  freeSpot,
  knownPlacements,
  nextTableLabel,
  occupant,
  seatAtTable,
  swapPlacements,
  undoMoves,
  type Move,
  type PlanTable,
} from "@/lib/seating/plan";
import { isTypingTarget, undoRedoFor } from "@/lib/shortcuts";
import { deleteTable, placeGuests, reloadSeatPlan, saveTable, setRoomSize, swapGuests } from "@/server/actions/seating";
import type { SeatPlan } from "@/server/queries/seating";
import type { ActionResult } from "@/server/actions/result";
import { useMediaQuery, TABLET_UP } from "@/components/ui/use-media-query";
import { GuestsView } from "./guests-view";
import { RoomView } from "./room-view";
import { TablePanel } from "./table-panel";

/**
 * The seating plan (spec 75). One reducer holds the plan; every action shows at
 * once, then sends one server action. On failure the plan is read again from the
 * server (no retry). No timer: it reloads when the tab comes back into view, or
 * from Refresh.
 */

export type Selection = { kind: "guests"; ids: string[] } | { kind: "table"; id: string } | null;

type State = { plan: SeatPlan; selection: Selection; message: string | null; saving: number };
type Action =
  | { type: "plan"; plan: SeatPlan }
  | { type: "change"; fn: (plan: SeatPlan) => SeatPlan }
  | { type: "select"; selection: Selection }
  | { type: "message"; message: string | null }
  | { type: "saving"; by: 1 | -1 };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "plan": {
      const sel = state.selection;
      const keep = sel?.kind === "table" && action.plan.tables.some((t) => t.id === sel.id) ? sel : null;
      return { ...state, plan: action.plan, selection: keep };
    }
    case "change":
      return { ...state, plan: action.fn(state.plan) };
    case "select":
      return { ...state, selection: action.selection, message: null };
    case "message":
      return { ...state, message: action.message };
    case "saving":
      return { ...state, saving: state.saving + action.by };
  }
}

export type EventOption = { id: string; name: string };

export function SeatingScreen({ eventId, events, initial }: { eventId: string; events: EventOption[]; initial: SeatPlan }) {
  const router = useRouter();
  const [state, dispatch] = useReducer(reducer, { plan: initial, selection: null, message: null, saving: 0 });
  const { plan, selection, message, saving } = state;
  const tablet = useMediaQuery(TABLET_UP, true);
  const [view, setView] = useState<"guests" | "room">("guests");
  const [roomOpen, setRoomOpen] = useState(false);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
  const undoRef = useRef<(() => void) | null>(null);

  // The view each device used last; a phone always starts on the Guests view.
  useEffect(() => {
    const saved = window.localStorage.getItem("seating:view");
    if (tablet && (saved === "room" || saved === "guests")) setView(saved);
  }, [tablet]);
  const chooseView = (v: "guests" | "room") => {
    setView(v);
    window.localStorage.setItem("seating:view", v);
  };

  const placements = useMemo(() => knownPlacements(plan.placements, plan.guests), [plan.placements, plan.guests]);
  const guestById = useMemo(() => new Map(plan.guests.map((g) => [g.id, g])), [plan.guests]);

  const reload = useCallback(async () => {
    const r = await reloadSeatPlan(eventId);
    if (r.ok) dispatch({ type: "plan", plan: r.data });
    else dispatch({ type: "message", message: r.error });
  }, [eventId]);

  // A tab coming back into view reads the plan again, unless a write is on its way.
  const savingRef = useRef(0);
  savingRef.current = saving;
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible" && savingRef.current === 0) void reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  /** Shows a change, sends it, and on failure says why and reads the plan again. */
  const commit = useCallback(
    async (fn: (p: SeatPlan) => SeatPlan, send: () => Promise<ActionResult<unknown>>, undo: { label: string; run: () => void } | null) => {
      dispatch({ type: "change", fn });
      dispatch({ type: "saving", by: 1 });
      let r: ActionResult<unknown>;
      try {
        r = await send();
      } catch {
        r = { ok: false, error: "Couldn't reach the server. Nothing was saved." };
      }
      dispatch({ type: "saving", by: -1 });
      if (!r.ok) {
        dispatch({ type: "message", message: r.error });
        undoRef.current = null;
        setUndoLabel(null);
        await reload();
        return;
      }
      undoRef.current = undo?.run ?? null;
      setUndoLabel(undo?.label ?? null);
    },
    [reload],
  );

  const place = useCallback(
    (moves: Move[], label: string, undoable = true) => {
      const before = placements;
      void commit(
        (p) => ({ ...p, placements: applyMoves(p.placements, moves) }),
        () => placeGuests(eventId, moves),
        undoable ? { label, run: () => place(undoMoves(before, moves), label, false) } : null,
      );
    },
    [commit, eventId, placements],
  );

  const swap = useCallback(
    (a: string, b: string, undoable = true) => {
      void commit(
        (p) => ({ ...p, placements: swapPlacements(p.placements, a, b) }),
        () => swapGuests(eventId, a, b),
        undoable ? { label: "swap", run: () => swap(a, b, false) } : null,
      );
    },
    [commit, eventId],
  );

  const putTable = useCallback(
    (next: PlanTable, prev: PlanTable | null, label: string, undoable = true) => {
      void commit(
        (p) => ({ ...p, tables: prev ? p.tables.map((t) => (t.id === next.id ? next : t)) : [...p.tables, next] }),
        () => saveTable(eventId, next, prev === null),
        !undoable
          ? null
          : prev
            ? { label, run: () => putTable(prev, next, label, false) }
            : { label, run: () => void commit((p) => ({ ...p, tables: p.tables.filter((t) => t.id !== next.id) }), () => deleteTable(eventId, next.id), null) },
      );
    },
    [commit, eventId],
  );

  const removeTable = useCallback(
    (table: PlanTable) => {
      const seated = placements.filter((p) => p.tableId === table.id).length;
      if (seated > 0 && !window.confirm(`Delete ${table.label}? Its ${seated} ${seated === 1 ? "guest goes" : "guests go"} back to the list.`)) return;
      dispatch({ type: "select", selection: null });
      void commit(
        (p) => ({ ...p, tables: p.tables.filter((t) => t.id !== table.id), placements: p.placements.filter((x) => x.tableId !== table.id) }),
        () => deleteTable(eventId, table.id),
        null,
      );
    },
    [commit, eventId, placements],
  );

  const setRoom = useCallback(
    (size: { width: number; depth: number }, undoable = true) => {
      const prev = plan.room;
      void commit(
        (p) => ({ ...p, room: size }),
        () => setRoomSize(eventId, size),
        undoable ? { label: "room size", run: () => setRoom(prev, false) } : null,
      );
    },
    [commit, eventId, plan.room],
  );

  const addTable = () => {
    const n = plan.tables.length;
    const table: PlanTable = {
      id: crypto.randomUUID(),
      label: nextTableLabel(plan.tables),
      shape: "round",
      chairs: 8,
      ...freeSpot(plan.tables, plan.room),
      rotation: 0,
      sortOrder: n === 0 ? 0 : Math.max(...plan.tables.map((t) => t.sortOrder)) + 1,
    };
    putTable(table, null, "add table");
    dispatch({ type: "select", selection: { kind: "table", id: table.id } });
  };

  // ---- taps ---------------------------------------------------------------
  const selectedGuests = selection?.kind === "guests" ? selection.ids : [];
  const isSeated = useCallback((id: string) => placements.some((p) => p.guestId === id), [placements]);
  const names = (ids: string[]) => {
    const first = guestById.get(ids[0] ?? "")?.name ?? "guest";
    return ids.length > 1 ? `${first} and ${ids.length - 1} more` : first;
  };

  const onGuest = (id: string) => {
    const same = selectedGuests.length === 1 && selectedGuests[0] === id;
    dispatch({ type: "select", selection: same ? null : { kind: "guests", ids: [id] } });
  };
  const onHousehold = (ids: string[]) => dispatch({ type: "select", selection: ids.length ? { kind: "guests", ids } : null });

  const seatOn = (table: PlanTable, chair: number | null) => {
    const moves = seatAtTable(selectedGuests, table, placements, chair);
    if (!moves) {
      const free = table.chairs - placements.filter((p) => p.tableId === table.id && !selectedGuests.includes(p.guestId)).length;
      dispatch({ type: "message", message: `${table.label} has ${free} free ${free === 1 ? "chair" : "chairs"}; nobody was moved.` });
      return;
    }
    place(moves, `seat ${names(selectedGuests)}`);
    dispatch({ type: "select", selection: null });
  };

  const onChair = (tableId: string, chair: number) => {
    const table = plan.tables.find((t) => t.id === tableId);
    if (!table) return;
    const who = occupant(placements, tableId, chair);
    if (selectedGuests.length === 0) {
      if (who) dispatch({ type: "select", selection: { kind: "guests", ids: [who] } });
      return;
    }
    if (!who) return seatOn(table, chair);
    if (selectedGuests.length === 1 && selectedGuests[0] === who) return dispatch({ type: "select", selection: null });
    if (selectedGuests.length === 1 && isSeated(selectedGuests[0]!)) {
      swap(selectedGuests[0]!, who);
      return dispatch({ type: "select", selection: null });
    }
    dispatch({ type: "message", message: `That chair is taken by ${guestById.get(who)?.name ?? "someone"}. Tap an empty one.` });
  };

  const onTable = (tableId: string) => {
    const table = plan.tables.find((t) => t.id === tableId);
    if (!table) return;
    if (selectedGuests.length > 0) return seatOn(table, null);
    dispatch({ type: "select", selection: { kind: "table", id: tableId } });
  };

  const unseatSelected = () => {
    const ids = selectedGuests.filter(isSeated);
    if (ids.length === 0) return;
    place(ids.map((guestId) => ({ guestId, tableId: null, chair: null })), `unseat ${names(ids)}`);
    dispatch({ type: "select", selection: null });
  };

  const clear = () => dispatch({ type: "select", selection: null });

  // Esc lets go; Cmd+Z / Ctrl+Z undoes the last change (never while typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return dispatch({ type: "select", selection: null });
      if (undoRedoFor(e, isTypingTarget(e.target as HTMLElement | null)) === "undo" && undoRef.current) {
        e.preventDefault();
        const run = undoRef.current;
        undoRef.current = null;
        setUndoLabel(null);
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const undo = () => {
    const run = undoRef.current;
    undoRef.current = null;
    setUndoLabel(null);
    run?.();
  };

  const selectedTable = selection?.kind === "table" ? (plan.tables.find((t) => t.id === selection.id) ?? null) : null;
  const unseatedCount = plan.guests.length - placements.length;
  const seatedSelected = selectedGuests.some(isSeated);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {events.length > 1 ? (
          <label className="flex items-center gap-2 text-sm">
            <span className="sr-only">Event</span>
            <select className="field h-11 w-auto" value={eventId} onChange={(e) => router.push(`/events/${e.target.value}/seating`)}>
              {events.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <div className="flex rounded-lg border border-app-line p-0.5" role="group" aria-label="View">
          {(["guests", "room"] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => chooseView(v)}
              className={`h-10 rounded-md px-4 text-sm ${view === v ? "bg-app-toggle-active text-white shadow-sm" : "text-app-muted"}`}
            >
              {v === "guests" ? "Guests" : "Room"}
            </button>
          ))}
        </div>
        <button type="button" className="btn h-11" onClick={addTable}>
          Add table
        </button>
        {view === "room" ? (
          <button type="button" className="btn h-11" aria-expanded={roomOpen} onClick={() => setRoomOpen((o) => !o)}>
            Room {(plan.room.width / 100).toFixed(1).replace(/\.0$/, "")} × {(plan.room.depth / 100).toFixed(1).replace(/\.0$/, "")} m
          </button>
        ) : null}
        <button type="button" className="btn h-11" onClick={undo} disabled={!undoLabel} title={undoLabel ? `Undo ${undoLabel}` : "Nothing to undo"}>
          Undo
        </button>
        <button type="button" className="btn h-11" onClick={() => void reload()}>
          Refresh
        </button>
        <span className="ml-auto text-sm text-app-muted" aria-live="polite">
          {unseatedCount > 0 ? `${unseatedCount} to seat` : plan.guests.length > 0 ? "Everyone is seated" : "No guests to seat"}
          {" · "}
          {saving > 0 ? "Saving…" : "Saved"}
        </span>
      </div>

      {roomOpen && view === "room" ? <RoomSizeForm room={plan.room} onSave={(s) => { setRoom(s); setRoomOpen(false); }} /> : null}

      {message ? (
        <p role="alert" className="flex items-center justify-between gap-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {message}
          <button type="button" className="text-amber-900 underline" onClick={() => dispatch({ type: "message", message: null })}>
            OK
          </button>
        </p>
      ) : null}

      <div className="flex gap-3">
        <div className="min-w-0 flex-1">
          {view === "guests" ? (
            <GuestsView
              plan={plan}
              placements={placements}
              selected={selectedGuests}
              onGuest={onGuest}
              onHousehold={onHousehold}
              onChair={onChair}
              onTable={onTable}
              onEdit={(id) => dispatch({ type: "select", selection: { kind: "table", id } })}
            />
          ) : (
            <RoomView
              plan={plan}
              placements={placements}
              guestById={guestById}
              selection={selection}
              onGuest={onGuest}
              onHousehold={onHousehold}
              onChair={onChair}
              onTable={onTable}
              onFloor={clear}
              onMoveTable={(table, x, y) => putTable({ ...table, x, y }, table, `move ${table.label}`)}
            />
          )}
        </div>
        {selectedTable ? (
          <TablePanel
            key={selectedTable.id}
            table={selectedTable}
            seated={placements.filter((p) => p.tableId === selectedTable.id).length}
            onSave={(next) => putTable(next, selectedTable, `edit ${selectedTable.label}`)}
            onDelete={() => removeTable(selectedTable)}
            onClose={clear}
          />
        ) : null}
      </div>

      {selectedGuests.length > 0 ? (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-app-line bg-app-surface px-4 py-3 shadow-lg">
          <span className="text-sm">
            <strong className="font-medium">{names(selectedGuests)}</strong>: tap {seatedSelected && selectedGuests.length === 1 ? "an empty chair to move, or a taken one to swap" : "a chair or a table"}
          </span>
          <span className="ml-auto flex gap-2">
            {seatedSelected ? (
              <button type="button" className="btn h-11" onClick={unseatSelected}>
                Unseat
              </button>
            ) : null}
            <button type="button" className="btn h-11" onClick={clear}>
              Cancel
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );
}

function RoomSizeForm({ room, onSave }: { room: { width: number; depth: number }; onSave: (s: { width: number; depth: number }) => void }) {
  const [w, setW] = useState(String(room.width / 100));
  const [d, setD] = useState(String(room.depth / 100));
  const width = Math.round(Number(w) * 100);
  const depth = Math.round(Number(d) * 100);
  const valid = width >= 300 && width <= 20000 && depth >= 300 && depth <= 20000;
  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-xl border border-app-line bg-app-surface p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ width, depth });
      }}
    >
      <label className="text-sm">
        Width (m)
        <input className="field mt-1 h-11 w-24" inputMode="decimal" value={w} onChange={(e) => setW(e.target.value)} />
      </label>
      <label className="text-sm">
        Depth (m)
        <input className="field mt-1 h-11 w-24" inputMode="decimal" value={d} onChange={(e) => setD(e.target.value)} />
      </label>
      <button type="submit" className="btn btn-primary h-11" disabled={!valid}>
        Save
      </button>
      {!valid ? <span className="text-sm text-app-muted">3 to 200 m each way</span> : null}
    </form>
  );
}
