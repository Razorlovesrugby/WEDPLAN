"use client";

import type { ReactNode } from "react";
import { Popover } from "@/components/ui/popover";
import { SearchField } from "@/components/ui/search-field";
import type { CollaboratorRow, CutLineRow, EventRow, TagRow } from "@/lib/types/database";
import { FilterFields, useGuestFilterParams } from "./filter-bar";

const icon = "h-[18px] w-[18px] shrink-0";
const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/**
 * The laptop's guest toolbar (spec 63 §3.3): Filters, the search field,
 * Columns and Export, in one row. Every field of the old filter bar is in the
 * Filters popover; Columns holds the table's own two choices (passed in as
 * `columns`, because the table owns that state); Export has both downloads,
 * carrying the current filters. Filters write to the URL, as before.
 * From the phone's width the old `FilterBar` is used instead (spec 48).
 */
export function GuestsToolbar({
  tags,
  events,
  cutLines,
  collaborators,
  activeCount,
  columns,
  exportQuery,
}: {
  tags: TagRow[];
  events: EventRow[];
  cutLines: CutLineRow[];
  collaborators: CollaboratorRow[];
  activeCount: number;
  columns: ReactNode;
  /** The current filters as a query string, e.g. "?rsvp=pending", or "". */
  exportQuery: string;
}) {
  const params = useGuestFilterParams();
  return (
    <div className={`hidden flex-wrap items-center gap-3 md:flex ${params.pending ? "opacity-70" : ""}`}>
      <Popover
        label={activeCount > 0 ? `Filters, ${activeCount} set` : "Filters"}
        panelClassName="w-[min(44rem,calc(100vw-2rem))]"
        trigger={
          <>
            <svg aria-hidden viewBox="0 0 24 24" className={icon} {...stroke}>
              <path d="M4 6h16M7 12h10M10 18h4" />
            </svg>
            Filters{activeCount > 0 ? ` · ${activeCount}` : ""}
          </>
        }
      >
        <div className="grid grid-cols-2 items-end gap-3 lg:grid-cols-3">
          <FilterFields
            tags={tags}
            events={events}
            cutLines={cutLines}
            collaborators={collaborators}
            activeCount={activeCount}
            params={params}
          />
        </div>
      </Popover>

      <SearchField
        aria-label="Search guests"
        defaultValue={params.current("q")}
        placeholder="Name, email, household"
        onChange={(event) => params.setSearch(event.target.value)}
        className="min-w-56 flex-1"
      />

      <Popover
        label="Columns and rows"
        buttonClassName="btn !h-10 !w-10 !p-0"
        align="right"
        panelClassName="w-72 space-y-4"
        trigger={
          <svg aria-hidden viewBox="0 0 24 24" className={icon} {...stroke}>
            <path d="M4 5h16v14H4V5Zm5.5 0v14m5-14v14" />
          </svg>
        }
      >
        {columns}
      </Popover>

      <Popover
        label="Export"
        align="right"
        panelClassName="w-56 !p-1"
        trigger={
          <>
            <svg aria-hidden viewBox="0 0 24 24" className={icon} {...stroke}>
              <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />
            </svg>
            Export
          </>
        }
      >
        {/* Both carry the current filters, so "everyone who hasn't answered" is one click (spec 47). */}
        <a href={`/api/export/guests${exportQuery}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-app-fill/60">
          Guests (CSV)
        </a>
        <a href={`/api/export/catering${exportQuery}`} className="block rounded-lg px-3 py-2 text-sm hover:bg-app-fill/60">
          Catering numbers
        </a>
      </Popover>
    </div>
  );
}
