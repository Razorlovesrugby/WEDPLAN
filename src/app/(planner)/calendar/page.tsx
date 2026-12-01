import { CalendarView } from "@/components/lists/calendar-view";
import { ViewSwitcher } from "@/components/ui/sliding-tabs";
import { TASKS_TABS } from "@/lib/nav-tabs";
import { getTimelineItems } from "@/server/queries/lists";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const wedding = await requireWedding();
  const items = await getTimelineItems(wedding.id);

  return (
    <div className="space-y-4">
      <PageHeader tabs={<ViewSwitcher tabs={TASKS_TABS} />} title="Calendar" description="Tasks and reminders laid out by date." />
      <CalendarView items={items} windowDays={wedding.reminder_window_days} timezone={wedding.timezone} />
    </div>
  );
}
