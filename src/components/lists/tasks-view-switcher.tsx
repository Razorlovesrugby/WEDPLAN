"use client";

import type { ReactNode } from "react";
import { ViewSwitcher, type Segment } from "@/components/ui/sliding-tabs";
import { TASKS_TABS } from "@/lib/nav-tabs";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const icon = (path: ReactNode) => (
  <svg aria-hidden viewBox="0 0 24 24" className="h-[18px] w-[18px]" {...stroke}>
    {path}
  </svg>
);

const ICONS: Record<string, ReactNode> = {
  "/board": icon(<path d="M4 5h5v14H4V5Zm7 0h5v9h-5V5Zm7 0h2v5h-2V5Z" />),
  "/lists": icon(<path d="M9 6.5h11M9 12h11M9 17.5h11M4 6.5h.01M4 12h.01M4 17.5h.01" />),
  "/calendar": icon(<path d="M4 6h16v14H4V6Zm0 4h16M8.5 3.5v4M15.5 3.5v4" />),
  "/timeline": icon(<path d="M4 7h9M8 12h11M6 17h8" />),
};

/**
 * Tasks' four views as Folia's dark view switcher (spec 64 §3.1): Board, List,
 * Calendar, Timeline, each with an icon. Same routes as before.
 */
export function TasksViewSwitcher() {
  const tabs: Segment[] = TASKS_TABS.map((tab) => ({ ...tab, icon: ICONS[tab.href] }));
  return <ViewSwitcher tabs={tabs} label="Tasks views" />;
}
