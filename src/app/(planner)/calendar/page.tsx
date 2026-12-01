import { CalendarView } from "@/components/lists/calendar-view";
import { TasksViewSwitcher } from "@/components/lists/tasks-view-switcher";
import { getTimelineItems } from "@/server/queries/lists";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const wedding = await requireWedding();
  const items = await getTimelineItems(wedding.id);

  return (
    <div className="space-y-4">
      <PageHeader tabs={<TasksViewSwitcher />} title="Tasks" description="Track your wedding planning tasks and stay organised" tabsAlign="end" />
      <CalendarView items={items} windowDays={wedding.reminder_window_days} timezone={wedding.timezone} />
    </div>
  );
}
