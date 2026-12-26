"use client";

import { useState } from "react";
import { MAX_CHAIRS, normaliseDegrees, type PlanTable, type Shape } from "@/lib/seating/plan";

const SHAPES: { value: Shape; label: string }[] = [
  { value: "round", label: "Round" },
  { value: "rect", label: "Rectangle" },
  { value: "long", label: "Long (one side)" },
];

/** A table's name, shape, chairs and turn; or delete it (spec 75 §4.4). Each change saves on its own. */
export function TablePanel({
  table,
  seated,
  onSave,
  onDelete,
  onClose,
}: {
  table: PlanTable;
  seated: number;
  onSave: (next: PlanTable) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [label, setLabel] = useState(table.label);
  const [chairs, setChairs] = useState(String(table.chairs));
  const n = Number(chairs);
  const chairsValid = Number.isInteger(n) && n >= 1 && n <= MAX_CHAIRS;

  const saveLabel = () => {
    const next = label.trim();
    if (next && next.length <= 40 && next !== table.label) onSave({ ...table, label: next });
    else setLabel(table.label);
  };
  const saveChairs = () => {
    if (chairsValid && n !== table.chairs) onSave({ ...table, chairs: n });
    else setChairs(String(table.chairs));
  };

  return (
    <aside aria-label={`Edit ${table.label}`} className="w-64 shrink-0 space-y-4 self-start rounded-xl border border-app-line bg-app-surface p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-medium">{table.label}</h2>
        <button type="button" className="btn h-11" onClick={onClose}>
          Done
        </button>
      </div>
      <label className="block text-sm">
        Name
        <input
          className="field mt-1 h-11"
          value={label}
          maxLength={40}
          onChange={(e) => setLabel(e.target.value)}
          onBlur={saveLabel}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
      </label>
      <label className="block text-sm">
        Shape
        <select className="field mt-1 h-11" value={table.shape} onChange={(e) => onSave({ ...table, shape: e.target.value as Shape })}>
          {SHAPES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm">
        Chairs (1 to {MAX_CHAIRS})
        <input
          className="field mt-1 h-11"
          inputMode="numeric"
          value={chairs}
          onChange={(e) => setChairs(e.target.value)}
          onBlur={saveChairs}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
        />
        <span className="mt-1 block text-xs text-app-muted">{seated} seated</span>
      </label>
      <div className="text-sm">
        Turn
        <div className="mt-1 flex gap-2">
          <button type="button" className="btn h-11 flex-1" onClick={() => onSave({ ...table, rotation: normaliseDegrees(table.rotation - 15) })}>
            ↺ 15°
          </button>
          <button type="button" className="btn h-11 flex-1" onClick={() => onSave({ ...table, rotation: normaliseDegrees(table.rotation + 15) })}>
            ↻ 15°
          </button>
        </div>
      </div>
      <button type="button" className="btn h-11 w-full text-red-700" onClick={onDelete}>
        Delete table
      </button>
    </aside>
  );
}
