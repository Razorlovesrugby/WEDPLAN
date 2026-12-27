"use client";

import { useState } from "react";
import { hasInside, MAX_PER_SIDE, seatCount, sizeOf, withInside, type PlanTable, type Shape } from "@/lib/seating/plan";

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const metres = (cm: number) => `${(cm / 100).toFixed(1)} m`;

function Stepper({
  label,
  value,
  onStep,
  min = false,
  max = false,
  compact = false,
}: {
  label: string;
  value: string | number;
  onStep: (by: 1 | -1) => void;
  /** At its lowest or highest already. */
  min?: boolean;
  max?: boolean;
  /** Without its label, for the U's grid. */
  compact?: boolean;
}) {
  const button = `flex shrink-0 items-center justify-center rounded-full text-xl leading-none hover:bg-app-fill disabled:opacity-35 ${
    compact ? "h-11 w-9" : "h-11 w-11 border border-app-line bg-app-surface"
  }`;
  const control = (
    <span className={`flex items-center ${compact ? "justify-between rounded-full bg-app-fill/70" : "gap-1"}`}>
      <button type="button" className={button} aria-label={`Less: ${label}`} disabled={min} onClick={() => onStep(-1)}>
        −
      </button>
      <output className={`text-center font-semibold tabular-nums ${compact ? "" : "w-14"}`}>{value}</output>
      <button type="button" className={button} aria-label={`More: ${label}`} disabled={max} onClick={() => onStep(1)}>
        +
      </button>
    </span>
  );
  if (compact) return control;
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3">
      <span>{label}</span>
      {control}
    </div>
  );
}

function SidesSwitch({ both, onChange }: { both: boolean; onChange: (both: boolean) => void }) {
  return (
    <div role="group" aria-label="Where people sit" className="my-2 grid grid-cols-2 rounded-full bg-app-fill p-1">
      {([false, true] as const).map((value) => (
        <button
          key={String(value)}
          type="button"
          aria-pressed={both === value}
          onClick={() => onChange(value)}
          className={`min-h-10 rounded-full px-2 font-medium ${both === value ? "bg-app-surface shadow-[var(--app-shadow-card)]" : "text-app-muted"}`}
        >
          {value ? "Both sides" : "Outside only"}
        </button>
      ))}
    </div>
  );
}

const SHAPES: { shape: Shape; label: string; drawing: string }[] = [
  { shape: "round", label: "Round", drawing: "M20 4a11 11 0 1 0 0 22 11 11 0 0 0 0-22Z" },
  { shape: "long", label: "Long", drawing: "M4 9h32v12H4Z" },
  { shape: "u", label: "U shape", drawing: "M7 26V4h26v22h-7V11H14v15Z" },
];

export type NewTables = { shape: Shape; count: number; seats: number; both: boolean };

export function AddTables({ onAdd }: { onAdd: (tables: NewTables) => void }) {
  const [form, setForm] = useState<NewTables>({ shape: "round", count: 1, seats: 8, both: false });
  const isU = form.shape === "u";
  const least = isU ? 10 : 1;
  const most = isU ? 100 : form.shape === "long" ? 60 : 30;
  return (
    <div className="p-4">
      <h2 className="mb-3 text-base font-semibold">Add tables</h2>
      <div className="mb-2 grid grid-cols-3 gap-2">
        {SHAPES.map(({ shape, label, drawing }) => (
          <button
            key={shape}
            type="button"
            aria-pressed={form.shape === shape}
            onClick={() => setForm({ ...form, shape, seats: (shape === "u") === isU ? Math.min(form.seats, shape === "round" ? 30 : 60) : shape === "u" ? 20 : 8 })}
            className={`flex h-20 flex-col items-center justify-center gap-1.5 rounded-xl border font-medium ${
              form.shape === shape ? "border-app-primary bg-app-primary/5 ring-1 ring-app-primary" : "border-app-line hover:bg-app-fill/60"
            }`}
          >
            <svg aria-hidden viewBox="0 0 40 30" fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" className="h-7 w-10">
              <path d={drawing} />
            </svg>
            {label}
          </button>
        ))}
      </div>
      {isU ? <SidesSwitch both={form.both} onChange={(both) => setForm({ ...form, both })} /> : null}
      <Stepper label="How many" value={form.count} min={form.count === 1} max={form.count === 30} onStep={(by) => setForm({ ...form, count: form.count + by })} />
      <Stepper
        label="Seats each"
        value={form.seats}
        min={form.seats <= least}
        max={form.seats >= most}
        onStep={(by) => setForm({ ...form, seats: clamp(form.seats + by * (isU ? 2 : 1), least, most) })}
      />
      <button
        type="button"
        className="btn btn-primary mt-2 min-h-11 w-full"
        onClick={() => {
          onAdd(form);
          setForm({ ...form, count: 1 });
        }}
      >
        {form.count > 1 ? `Add ${form.count} tables` : "Add table"}
      </button>
      <p className="mt-4 text-app-muted">Click a table to change its seats, size or name. Drag it to move it; its guests stay in their seats.</p>
    </div>
  );
}

const U_TABLES = [
  ["Left table", "lo", "li"],
  ["Top table", "to", "ti"],
  ["Right table", "ro", "ri"],
] as const;

export function EditTable({
  table,
  onChange,
  onCopy,
  onDelete,
  onDone,
}: {
  table: PlanTable;
  onChange: (table: PlanTable) => void;
  onCopy: () => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const size = sizeOf(table);
  const count = (side: string) => table.sides[side] ?? 0;
  const total = seatCount(table);
  const setSide = (side: string, by: number) => onChange({ ...table, sides: { ...table.sides, [side]: clamp(count(side) + by, 0, MAX_PER_SIDE) } });
  /** A table keeps at least one seat. */
  const side = (key: string, label: string, compact = false) => (
    <Stepper key={key} label={label} compact={compact} value={count(key)} min={count(key) === 0 || total === 1} max={count(key) >= MAX_PER_SIDE} onStep={(by) => setSide(key, by)} />
  );
  const setLength = (by: number) => onChange({ ...table, length: clamp(size.w + by * 10, size.minLength, 5000) });

  return (
    <div className="p-4">
      <h2 className="mb-3 text-base font-semibold">{table.label}</h2>
      <label className="block">
        <span className="mb-1 block text-app-muted">Name</span>
        <input
          key={`${table.id}:${table.label}`}
          className="field min-h-11"
          defaultValue={table.label}
          maxLength={40}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
          onBlur={(event) => {
            const label = event.currentTarget.value.trim();
            if (label && label !== table.label) onChange({ ...table, label });
            else event.currentTarget.value = table.label;
          }}
        />
      </label>

      {table.shape === "round" ? (
        side("r", "Seats")
      ) : table.shape === "long" ? (
        <>
          {side("a", "Seats, one side")}
          {side("b", "Seats, other side")}
          <div className="flex min-h-[52px] items-center justify-between gap-3">
            <label htmlFor="seat-ends">A seat at each end</label>
            <input
              id="seat-ends"
              type="checkbox"
              checked={count("y") + count("z") > 0}
              disabled={total > 0 && total === count("y") + count("z")}
              onChange={(event) => {
                const ends = event.target.checked ? 1 : 0;
                onChange({ ...table, sides: { ...table.sides, y: ends, z: ends } });
              }}
            />
          </div>
        </>
      ) : (
        <>
          <div className="mt-3 flex justify-between">
            <span>Seats</span>
            <span className="font-semibold">{total}</span>
          </div>
          <SidesSwitch both={hasInside(table)} onChange={(both) => onChange(withInside(table, both))} />
          <p className="text-app-muted">Three tables joined. Set the seats on each one.</p>
          <div className="my-2 grid grid-cols-[3rem_1fr_1fr] items-center gap-x-2 gap-y-1.5 leading-tight">
            <span />
            <span className="text-center text-app-muted">Outside</span>
            <span className="text-center text-app-muted">Inside</span>
            {U_TABLES.map(([label, outside, inside]) => [
              <span key={label}>{label}</span>,
              side(outside, `${label}, outside`, true),
              side(inside, `${label}, inside`, true),
            ])}
          </div>
        </>
      )}

      <Stepper
        label={table.shape === "round" ? "Table width" : table.shape === "long" ? "Table length" : "Top table length"}
        value={metres(size.w)}
        min={size.w <= size.minLength}
        max={size.w >= 5000}
        onStep={setLength}
      />
      {table.shape === "u" ? (
        <Stepper
          label="Side tables length"
          value={metres(Math.max(size.minArm, table.arm))}
          min={table.arm <= size.minArm}
          max={table.arm >= 5000}
          onStep={(by) => onChange({ ...table, arm: clamp(Math.max(size.minArm, table.arm) + by * 10, size.minArm, 5000) })}
        />
      ) : null}

      <div className="mt-2 flex gap-2">
        {table.shape === "round" ? null : (
          <button type="button" className="btn min-h-11 flex-1" onClick={() => onChange({ ...table, rotation: (table.rotation + 45) % 360 })}>
            Turn
          </button>
        )}
        <button type="button" className="btn min-h-11 flex-1" onClick={onCopy}>
          Copy
        </button>
        <button type="button" className="btn min-h-11 flex-1 text-[rgb(var(--app-destructive))]" onClick={onDelete}>
          Delete
        </button>
      </div>
      <button type="button" className="btn btn-primary mt-2 min-h-11 w-full" onClick={onDone}>
        Done
      </button>
      <p className="mt-3 text-app-muted">Drag to move. The label shows the gap to the nearest table; orange is under 0.6 m.</p>
    </div>
  );
}
