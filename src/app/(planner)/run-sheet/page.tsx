import { RunSheetView } from "@/components/run-sheet/run-sheet-view";
import { UnderlineTabs } from "@/components/ui/sliding-tabs";
import { RUN_SHEET_TABS } from "@/lib/nav-tabs";
import { parseRunSheetParams } from "@/lib/run-sheet/view-params";
import { getRunSheet } from "@/server/queries/run-sheet";
import { getEvents, getSessionUser, getViewerKind, requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Run sheet" };

/** The schedule: By the hour or a list, narrowed by `?who=` and `?event=` (spec 56 §6.2). */
export default async function RunSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; who?: string; event?: string }>;
}) {
  const params = parseRunSheetParams(await searchParams);
  const wedding = await requireWedding();
  const user = await getSessionUser();
  const [{ items, options, contacts, groups, linkStates }, events, kind] = await Promise.all([
    getRunSheet(wedding.id, user?.id),
    getEvents(wedding.id),
    getViewerKind(),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader tabs={<UnderlineTabs tabs={RUN_SHEET_TABS} />} title="Run sheet" description="The day's schedule, hour by hour, and who is doing each part." />
      <RunSheetView
        mode="schedule"
        params={params}
        items={items}
        options={options}
        contacts={contacts}
        groups={groups}
        linkStates={linkStates}
        events={events.map((e) => ({ id: e.id, name: e.name }))}
        timeZone={wedding.timezone}
        weddingDate={wedding.wedding_date}
        canAddPeople={kind !== "planner"}
      />
    </div>
  );
}
