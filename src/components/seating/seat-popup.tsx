"use client";

import { useEffect, useRef, useState } from "react";
import type { Plan, SeatGuest } from "@/lib/seating/plan";
import { matches } from "./guests-panel";

/** What a click on a seat opens: who sits there, or a list to pick from. The screen places it; on a phone it is a sheet. */
export function SeatPopup({
  title,
  tableId,
  guest,
  guests,
  plan,
  onPick,
  onMove,
  onRemove,
  onClose,
}: {
  /** "Table 4, seat 2" */
  title: string;
  tableId: string;
  guest: SeatGuest | null;
  guests: readonly SeatGuest[];
  plan: Plan;
  onPick: (guestId: string) => void;
  onMove: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState("");
  const input = useRef<HTMLInputElement>(null);

  // Ready to type where there is a keyboard; on a touch screen that would open one over the plan.
  useEffect(() => {
    if (window.matchMedia("(hover: hover)").matches) input.current?.focus({ preventScroll: true });
  }, [title]);

  const close = (
    <button type="button" aria-label="Close" onClick={onClose} className="absolute right-1.5 top-1.5 flex h-11 w-11 items-center justify-center rounded-full text-xl text-app-muted hover:bg-app-fill">
      ×
    </button>
  );

  if (guest) {
    return (
      <div className="p-4">
        {close}
        <h2 className="pr-10 text-base font-semibold">{guest.name}</h2>
        <p className="text-app-muted">{title}</p>
        {guest.problem ? <p className="mt-1 font-medium text-[#b4560b]">{guest.problem}</p> : null}
        <div className="mt-3 flex gap-2">
          <button type="button" className="btn btn-primary min-h-11 flex-1" onClick={onMove}>
            Move
          </button>
          <button type="button" className="btn min-h-11 flex-1 text-[rgb(var(--app-destructive))]" onClick={onRemove}>
            Remove
          </button>
        </div>
      </div>
    );
  }

  const here = new Set(guests.filter((g) => plan.seats[g.id]?.tableId === tableId).map((g) => g.householdId));
  const free = guests.filter((g) => !plan.seats[g.id] && !g.problem && matches(g, search));
  const list = [...free.filter((g) => here.has(g.householdId)), ...free.filter((g) => !here.has(g.householdId))];
  const pick = (guestId: string) => {
    setSearch("");
    onPick(guestId);
  };

  return (
    <div className="pt-4">
      {close}
      <div className="px-4">
        <h2 className="text-base font-semibold">Who sits here?</h2>
        <p className="mb-2 text-app-muted">{title}</p>
        <input
          ref={input}
          type="search"
          className="field min-h-11"
          placeholder="Type a name"
          aria-label="Type a name"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && list[0]) {
              event.preventDefault();
              pick(list[0].id);
            }
          }}
        />
      </div>
      <div className="mt-2 max-h-56 overflow-y-auto pb-2">
        {list.map((g) => (
          <button key={g.id} type="button" onClick={() => pick(g.id)} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 text-left hover:bg-app-fill/60">
            <span className="truncate">{g.name}</span>
            {here.has(g.householdId) ? <span className="shrink-0 text-app-muted">household is here</span> : null}
          </button>
        ))}
        {list.length === 0 ? <p className="px-4 py-3 text-app-muted">{search ? "No one left by that name." : "Everyone has a seat."}</p> : null}
      </div>
    </div>
  );
}
