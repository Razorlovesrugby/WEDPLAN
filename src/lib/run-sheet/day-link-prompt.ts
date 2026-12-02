import type { RunSheetAssignee, RunSheetItem } from "../run-sheet";

/**
 * People on a job who have no day link yet (spec 66 §3.3). A collaborator has
 * a login and never needs one, so only vendors, guests and people count. Read
 * from data the run sheet already loads: the jobs' assignees and each link's
 * state. Zero when there are no jobs, or when everyone has a link.
 */
export function peopleWithoutLink(
  items: readonly { assignees: readonly Pick<RunSheetAssignee, "key" | "type">[] }[] | readonly RunSheetItem[],
  linkStates: Readonly<Record<string, "made" | "opened">>,
): number {
  const missing = new Set<string>();
  for (const item of items) {
    for (const a of item.assignees) {
      if (a.type !== "collaborator" && !linkStates[a.key]) missing.add(a.key);
    }
  }
  return missing.size;
}
