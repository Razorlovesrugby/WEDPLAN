import Link from "next/link";
import { BoardView } from "@/components/lists/board-view";
import { ViewSwitcher } from "@/components/ui/sliding-tabs";
import { TASKS_TABS } from "@/lib/nav-tabs";
import { getBoardItems, getLists } from "@/server/queries/lists";
import { requireWedding } from "@/server/queries/wedding";
import { PageHeader } from "@/components/ui/page-header";

export const metadata = { title: "Board" };

export default async function BoardPage({
  searchParams,
}: {
  searchParams: Promise<{ list?: string }>;
}) {
  const { list: listId } = await searchParams;
  const wedding = await requireWedding();
  const [items, lists] = await Promise.all([getBoardItems(wedding.id, listId), getLists(wedding.id)]);

  return (
    <div className="space-y-4">
      <PageHeader tabs={<ViewSwitcher tabs={TASKS_TABS} />} title="Board" description="Tasks as cards, in columns by how far along they are." actions={<><div className="flex flex-wrap gap-1 text-sm">
          <Link href="/board" className={`btn px-2 py-1 text-xs ${!listId ? "bg-ink text-white" : ""}`}>
            Every list
          </Link>
          {lists.map((list) => (
            <Link
              key={list.id}
              href={`/board?list=${list.id}`}
              className={`btn px-2 py-1 text-xs ${listId === list.id ? "bg-ink text-white" : ""}`}
            >
              {list.title}
            </Link>
          ))}
        </div></>} />
      <BoardView items={items} />
    </div>
  );
}
