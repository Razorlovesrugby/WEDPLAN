import { localDate } from "@/lib/day-links/my-day";

/** Times and dates as a day link shows them, always in the wedding's timezone. */
export function fmtTime(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-NZ", { timeZone, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
}
export function fmtRange(task: { startsAt: string; endsAt: string }, timeZone: string) {
  return `${fmtTime(task.startsAt, timeZone)} – ${fmtTime(task.endsAt, timeZone)}`;
}
export function fmtDay(iso: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-NZ", { timeZone, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso));
}
/** "Sunday" when it falls on another day than `today`, else null. */
export function otherDay(iso: string, today: string, timeZone: string): string | null {
  if (localDate(iso, timeZone) === localDate(today, timeZone)) return null;
  return new Intl.DateTimeFormat("en-NZ", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
}
/** Up to two letters for a person's circle: "Mere (planner)" → "M", "Nan Walker" → "NW". */
export function personInitials(name: string): string {
  return name.replace(/\(.*?\)/g, "").split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
}
