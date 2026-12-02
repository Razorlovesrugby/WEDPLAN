"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { sideLabel } from "@/lib/format";
import type { CollaboratorRow, CutLineRow, EventRow, TagRow } from "@/lib/types/database";

const RSVP_OPTIONS = [
  { value: "yes", label: "Attending" },
  { value: "no", label: "Declined" },
  { value: "maybe", label: "Maybe" },
  { value: "pending", label: "No answer" },
] as const;

const SIDE_VALUES = ["partner_a", "partner_b", "both", "other"] as const;

const MISSING_OPTIONS = [
  { value: "email", label: "No email" },
  { value: "dietary", label: "No dietary info" },
  { value: "address", label: "No address" },
] as const;

/**
 * Filters write to the URL rather than to component state, so a filtered list
 * is a link. That is also what makes the dashboard's click-through work: a
 * stat tile is a link carrying the filter that produced its number.
 */
export function useGuestFilterParams() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const searchDebounce = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(searchDebounce.current), []);

  function setParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    startTransition(() => router.replace(`/guests?${params.toString()}`, { scroll: false }));
  }

  // Typing a name shouldn't re-query on every keystroke — wait for a pause.
  function setSearch(value: string) {
    clearTimeout(searchDebounce.current);
    searchDebounce.current = setTimeout(() => setParam("q", value), 300);
  }

  function clearAll() {
    clearTimeout(searchDebounce.current);
    // Clearing filters keeps the table's view and grouping (spec 47).
    const kept = new URLSearchParams();
    for (const key of ["view", "rows"]) {
      const value = searchParams.get(key);
      if (value) kept.set(key, value);
    }
    const query = kept.toString();
    startTransition(() => router.replace(query ? `/guests?${query}` : "/guests", { scroll: false }));
  }

  const current = (key: string) => searchParams.get(key) ?? "";
  return { pending, setParam, setSearch, clearAll, current };
}

type FilterParams = ReturnType<typeof useGuestFilterParams>;

/** Every filter field, unchanged: the phone's folded grid and the laptop's Filters popover both show these. */
export function FilterFields({
  tags,
  events,
  cutLines,
  collaborators,
  activeCount,
  params,
}: {
  tags: TagRow[];
  events: EventRow[];
  cutLines: CutLineRow[];
  collaborators: CollaboratorRow[];
  activeCount: number;
  params: FilterParams;
}) {
  const { current, setParam, clearAll } = params;
  return (
    <>
      <label>
        <span className="mb-1 block text-xs text-muted">RSVP</span>
        <select value={current("rsvp")} onChange={(e) => setParam("rsvp", e.target.value)} className="field">
          <option value="">Any</option>
          {RSVP_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      {/* Shown with one event too once a reply bar has set it, so it can be seen and cleared. */}
      {events.length > 1 || current("event") ? (
        <label>
          <span className="mb-1 block text-xs text-muted">For event</span>
          <select value={current("event")} onChange={(e) => setParam("event", e.target.value)} className="field">
            <option value="">Any event</option>
            {events.map((event) => (
              <option key={event.id} value={event.id}>
                {event.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <label>
        <span className="mb-1 block text-xs text-muted">Tier</span>
        <select value={current("tier")} onChange={(e) => setParam("tier", e.target.value)} className="field">
          <option value="">Any</option>
          {[...cutLines]
            .sort((a, b) => a.position - b.position)
            .map((line) => (
              <option key={line.id} value={line.label}>
                {line.label}
                {line.position === 0 ? " — above the cut" : ""}
              </option>
            ))}
        </select>
      </label>

      <label>
        <span className="mb-1 block text-xs text-muted">Side</span>
        <select value={current("side")} onChange={(e) => setParam("side", e.target.value)} className="field">
          <option value="">Any</option>
          {SIDE_VALUES.map((value) => (
            <option key={value} value={value}>
              {sideLabel(value, collaborators)}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="mb-1 block text-xs text-muted">Tag</span>
        <select value={current("tag")} onChange={(e) => setParam("tag", e.target.value)} className="field">
          <option value="">Any</option>
          {tags.map((tag) => (
            <option key={tag.id} value={tag.id}>
              {tag.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="mb-1 block text-xs text-muted">Age</span>
        <select value={current("age")} onChange={(e) => setParam("age", e.target.value)} className="field">
          <option value="">Any</option>
          <option value="adult">Adults</option>
          <option value="child">Children</option>
          <option value="infant">Infants</option>
        </select>
      </label>

      <label>
        <span className="mb-1 block text-xs text-muted">Missing</span>
        <select value={current("missing")} onChange={(e) => setParam("missing", e.target.value)} className="field">
          <option value="">Nothing</option>
          {MISSING_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>

      {activeCount > 0 ? (
        <button type="button" className="btn" onClick={clearAll}>
          Clear {activeCount}
        </button>
      ) : null}
    </>
  );
}

export function FilterBar({
  tags,
  events,
  cutLines,
  collaborators,
  activeCount,
}: {
  tags: TagRow[];
  events: EventRow[];
  cutLines: CutLineRow[];
  collaborators: CollaboratorRow[];
  activeCount: number;
}) {
  const params = useGuestFilterParams();
  const { pending, setSearch, current } = params;
  // On a phone the filters fold away behind one button (spec 48); from md: up they always show.
  const [filtersOpen, setFiltersOpen] = useState(false);

  return (
    <div className={`flex flex-wrap items-end gap-2 ${pending ? "opacity-70" : ""}`}>
      <div className="flex w-full items-end gap-2 md:w-auto md:flex-1 md:basis-56">
        <label className="flex-1">
          <span className="mb-1 block text-xs text-muted max-md:sr-only">Search</span>
          <input
            type="search"
            defaultValue={current("q")}
            placeholder="Name, email, household"
            onChange={(e) => setSearch(e.target.value)}
            className="field max-md:min-h-11 max-md:rounded-xl max-md:border-transparent max-md:bg-line/50"
          />
        </label>
        <button
          type="button"
          aria-expanded={filtersOpen}
          aria-controls="guest-filters"
          onClick={() => setFiltersOpen((open) => !open)}
          className={`min-h-11 shrink-0 rounded-xl px-3 text-[15px] font-medium md:hidden ${
            filtersOpen || activeCount > 0 ? "bg-accent text-white" : "bg-line/50 text-accent"
          }`}
        >
          Filters{activeCount > 0 ? ` · ${activeCount}` : ""}
        </button>
      </div>

      <div
        id="guest-filters"
        className={filtersOpen ? "grid w-full grid-cols-2 gap-2 md:contents" : "hidden md:contents"}
      >
        <FilterFields
          tags={tags}
          events={events}
          cutLines={cutLines}
          collaborators={collaborators}
          activeCount={activeCount}
          params={params}
        />
      </div>
    </div>
  );
}
