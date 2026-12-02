import { RunSheetView } from "@/components/run-sheet/run-sheet-view";
import { UnderlineTabs } from "@/components/ui/sliding-tabs";
import { RUN_SHEET_TABS } from "@/lib/nav-tabs";
import { parseRunSheetParams, runSheetHref } from "@/lib/run-sheet/view-params";
import { InspectorPortal } from "@/components/shell/inspector";
import { PeopleEditor } from "@/components/settings/people-editor";
import { getPeople, getPersonEmails, getPersonLoads } from "@/server/queries/people";
import { getRunSheet } from "@/server/queries/run-sheet";
import { getEvents, getSessionUser, getViewerKind, requireWedding } from "@/server/queries/wedding";

export const metadata = { title: "Run sheet" };

/** The schedule: By the hour or a list, narrowed by `?who=` and `?event=` (spec 56 §6.2). */
export default async function RunSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; who?: string; event?: string; panel?: string; new?: string }>;
}) {
  const raw = await searchParams;
  const params = parseRunSheetParams(raw);
  const wedding = await requireWedding();
  const user = await getSessionUser();
  const [{ items, options, contacts, groups, linkStates }, events, kind] = await Promise.all([
    getRunSheet(wedding.id, user?.id),
    getEvents(wedding.id),
    getViewerKind(),
  ]);

  // People | + in the header opens Settings' people editor in the inspector (spec 66 §3.1); couple only, as the link is.
  const showPeople = kind !== "planner" && raw.panel === "people";
  const [people, loads] = showPeople
    ? await Promise.all([getPeople(wedding.id), getPersonLoads(wedding.id)])
    : [[], {}];
  const personEmails = showPeople ? await getPersonEmails(people).catch(() => ({}) as Record<string, string>) : {};

  return (
    <div className="space-y-4">
      {showPeople ? (
        <InspectorPortal inspectKey="panel:people" title="People" closeHref={runSheetHref("/run-sheet", params)}>
          <PeopleEditor people={people} emails={personEmails} loads={loads} canGrantAccess focusNew={raw.new === "1"} />
        </InspectorPortal>
      ) : null}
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
        tabs={<UnderlineTabs tabs={RUN_SHEET_TABS} />}
      />
    </div>
  );
}
