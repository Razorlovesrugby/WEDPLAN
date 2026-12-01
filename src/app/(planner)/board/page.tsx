import { BoardView } from "@/components/lists/board-view";
import { TasksViewSwitcher } from "@/components/lists/tasks-view-switcher";
import { getBoardItems, getLists } from "@/server/queries/lists";
import { getCollaborators, getSessionUser, requireWedding } from "@/server/queries/wedding";
import { getPeople } from "@/server/queries/people";
import { todayInZone } from "@/lib/timezone";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Board" };

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string }>;
}) {
  const { list: listId } = await searchParams;
  const wedding = await requireWedding();
  const [items, lists, collaborators, people, user] = await Promise.all([
    getBoardItems(wedding.id, listId),
    getLists(wedding.id),
    getCollaborators(wedding.id),
    getPeople(wedding.id),
    getSessionUser(),
  ]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tasks"
        description="Track your wedding planning tasks and stay organised"
        tabs={<TasksViewSwitcher />}
        tabsAlign="end"
      />
      <BoardView
        items={items}
        lists={lists.map((list) => ({ id: list.id, title: list.title }))}
        listId={listId}
        collaborators={collaborators}
        people={people}
        currentUserId={user?.id}
        timezone={wedding.timezone}
        today={todayInZone(wedding.timezone)}
      />
    </div>
  );
}
