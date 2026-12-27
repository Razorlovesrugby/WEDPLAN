"use client";

import { useState } from "react";
import type { Plan, SeatGuest } from "@/lib/seating/plan";

export const matches = (guest: SeatGuest, search: string) => `${guest.name} ${guest.householdName}`.toLowerCase().includes(search.trim().toLowerCase());

/** Who is coming, grouped by household: those still to seat, and those seated. */
export function GuestsPanel({
  plan,
  guests,
  waiting,
  held,
  onGuest,
  onHousehold,
}: {
  plan: Plan;
  guests: readonly SeatGuest[];
  waiting: number;
  held: readonly string[];
  onGuest: (guest: SeatGuest) => void;
  onHousehold: (guestIds: string[]) => void;
}) {
  const [tab, setTab] = useState<"unseated" | "seated">("unseated");
  const [search, setSearch] = useState("");
  const labelOf = new Map(plan.tables.map((table) => [table.id, table.label]));
  const unseated = guests.filter((guest) => !plan.seats[guest.id] && !guest.problem);
  const seated = guests.filter((guest) => plan.seats[guest.id]);
  const shown = (tab === "unseated" ? unseated : seated).filter((guest) => matches(guest, search));
  // Guests arrive sorted by household, so each household is one run.
  const households: { id: string; name: string; guests: SeatGuest[] }[] = [];
  for (const guest of shown) {
    const last = households[households.length - 1];
    if (last?.id === guest.householdId) last.guests.push(guest);
    else households.push({ id: guest.householdId, name: guest.householdName, guests: [guest] });
  }

  return (
    <div>
      <div className="sticky top-0 z-10 border-b border-app-line bg-app-surface p-4 pb-3">
        <input type="search" className="field min-h-11" placeholder="Find a guest" aria-label="Find a guest" value={search} onChange={(event) => setSearch(event.target.value)} />
        <div role="group" aria-label="Show" className="mt-2 grid grid-cols-2 gap-2">
          {(
            [
              ["unseated", `To seat ${unseated.length}`],
              ["seated", `Seated ${seated.length}`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-10 rounded-full border border-app-line font-medium ${tab === value ? "bg-app-fill" : "bg-app-surface text-app-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {households.map((household) => {
        const together = unseated.filter((guest) => guest.householdId === household.id);
        return (
          <section key={household.id} className="pt-2">
            <div className="flex min-h-10 items-center justify-between gap-2 pl-4 pr-2 text-app-muted">
              <h3 className="truncate">{household.name}</h3>
              {tab === "unseated" && together.length > 1 ? (
                <button type="button" className="btn min-h-9 shrink-0 !px-3 !py-1 text-app-primary" onClick={() => onHousehold(together.map((guest) => guest.id))}>
                  Seat all {together.length}
                </button>
              ) : null}
            </div>
            {household.guests.map((guest) => {
              const on = held.includes(guest.id);
              const seat = plan.seats[guest.id];
              return (
                <button
                  key={guest.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onGuest(guest)}
                  className={`flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left ${on ? "bg-app-primary text-white" : "hover:bg-app-fill/60"}`}
                >
                  <span className="truncate">{guest.name}</span>
                  {seat ? (
                    <span className={`shrink-0 ${guest.problem ? "font-medium text-[#b4560b]" : "text-app-muted"}`}>{guest.problem ?? labelOf.get(seat.tableId)}</span>
                  ) : null}
                </button>
              );
            })}
          </section>
        );
      })}

      <p className="p-4 text-app-muted">
        {shown.length === 0 ? (
          <span className="mb-2 block text-app-ink">
            {search ? "No one by that name here." : tab === "seated" ? "No one is seated yet." : guests.length === 0 ? "No one has said yes yet." : "Everyone has a seat."}
          </span>
        ) : null}
        {waiting > 0 ? `Only guests who said yes. ${waiting} ${waiting === 1 ? "hasn't" : "haven't"} yet.` : null}
      </p>
    </div>
  );
}
