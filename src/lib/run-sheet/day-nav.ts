/**
 * The run sheet's date navigator (spec 66 §3.2) steps through exactly the days
 * the old day chooser offered: the days that have a job, in order. Returns the
 * day one step along, or null at either end (the arrow is then disabled).
 */
export function stepDay(days: readonly string[], day: string | null, delta: -1 | 1): string | null {
  if (day === null) return null;
  const at = days.indexOf(day);
  if (at === -1) return null;
  return days[at + delta] ?? null;
}
