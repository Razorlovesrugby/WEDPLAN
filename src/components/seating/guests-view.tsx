"use client";

import { useMemo, useState } from "react";
import { occupant, unseatedHouseholds, type Placement } from "@/lib/seating/plan";
import type { SeatPlan } from "@/server/queries/seating";

/** The unseated guests, by household; one tap selects. */
export function UnseatedList({
  plan,
  placements,
  selected,
  onGuest,
  onHousehold,
}: {
  plan: SeatPlan;
  placements: Placement[];
  selected: string[];
  onGuest: (id: string) => void;
  onHousehold: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState("");
  const households = useMemo(() => unseatedHouseholds(plan.guests, placements, query), [plan.guests, placements, query]);
  const count = plan.guests.length - placements.length;
  return (
    <section aria-label="Guests to seat" className="flex min-h-0 flex-col rounded-xl border border-app-line bg-app-surface">
      <div className="border-b border-app-line p-3">
        <h2 className="text-sm font-medium">{count} to seat</h2>
        <input
          type="search"
          className="field mt-2 h-11"
          placeholder="Search guests"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search guests"
        />
      </div>
      <ul className="min-h-0 flex-1 overflow-y-auto p-2">
        {households.length === 0 ? (
          <li className="p-3 text-sm text-app-muted">{query ? "Nobody matches." : count === 0 ? "Everyone is seated." : ""}</li>
        ) : null}
        {households.map((h) => {
          const all = h.guests.map((g) => g.id);
          const whole = all.length > 1 && all.every((id) => selected.includes(id)) && selected.length === all.length;
          return (
            <li key={h.id} className="mb-2">
              <button
                type="button"
                onClick={() => onHousehold(whole ? [] : all)}
                aria-pressed={whole}
                className={`flex min-h-11 w-full items-center justify-between rounded-md px-2 text-left text-xs font-medium uppercase tracking-wide ${whole ? "bg-app-primary text-white" : "text-app-muted hover:bg-app-fill"}`}
              >
                <span>{h.name}</span>
                {all.length > 1 ? <span className="normal-case tracking-normal">Seat all {all.length}</span> : null}
              </button>
              <ul>
                {h.guests.map((g) => {
                  const on = selected.includes(g.id);
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        onClick={() => onGuest(g.id)}
                        aria-pressed={on}
                        className={`flex min-h-11 w-full items-center rounded-md px-3 text-left text-sm ${on ? "bg-app-primary text-white" : "hover:bg-app-fill"}`}
                      >
                        {g.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The Guests view: who is left to seat, and every table as a card of chairs. */
export function GuestsView({
  plan,
  placements,
  selected,
  onGuest,
  onHousehold,
  onChair,
  onTable,
  onEdit,
}: {
  plan: SeatPlan;
  placements: Placement[];
  selected: string[];
  onGuest: (id: string) => void;
  onHousehold: (ids: string[]) => void;
  onChair: (tableId: string, chair: number) => void;
  onTable: (tableId: string) => void;
  onEdit: (tableId: string) => void;
}) {
  const nameOf = useMemo(() => new Map(plan.guests.map((g) => [g.id, g.name])), [plan.guests]);
  const choosing = selected.length > 0;
  return (
    <div className="grid gap-3 md:grid-cols-[minmax(220px,300px)_1fr]">
      <div className="md:sticky md:top-3 md:max-h-[calc(100dvh-8rem)]">
        <UnseatedList plan={plan} placements={placements} selected={selected} onGuest={onGuest} onHousehold={onHousehold} />
      </div>
      {plan.tables.length === 0 ? (
        <p className="rounded-xl border border-dashed border-app-line p-8 text-center text-sm text-app-muted">No tables yet. Add one to start seating.</p>
      ) : (
        <ul className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {plan.tables.map((t) => {
            const seated = placements.filter((p) => p.tableId === t.id).length;
            return (
              <li key={t.id} className="rounded-xl border border-app-line bg-app-surface">
                <div className="flex items-center gap-2 border-b border-app-line px-3 py-2">
                  <button
                    type="button"
                    onClick={() => onTable(t.id)}
                    className={`min-h-11 flex-1 rounded-md text-left text-sm font-medium ${choosing ? "text-app-primary underline" : ""}`}
                  >
                    {t.label}
                    <span className="ml-2 font-normal text-app-muted">
                      {seated} of {t.chairs}
                    </span>
                  </button>
                  <button type="button" className="btn h-11" onClick={() => onEdit(t.id)} aria-label={`Edit ${t.label}`}>
                    Edit
                  </button>
                </div>
                <ol className="p-1">
                  {Array.from({ length: t.chairs }, (_, chair) => {
                    const who = occupant(placements, t.id, chair);
                    const on = who !== null && selected.includes(who);
                    return (
                      <li key={chair}>
                        <button
                          type="button"
                          onClick={() => onChair(t.id, chair)}
                          aria-pressed={on}
                          className={`flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-sm ${on ? "bg-app-primary text-white" : "hover:bg-app-fill"}`}
                        >
                          <span className={`w-5 text-right text-xs ${on ? "text-white" : "text-app-faint"}`}>{chair + 1}</span>
                          {who ? <span>{nameOf.get(who)}</span> : <span className={on ? "" : "text-app-muted"}>empty</span>}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
