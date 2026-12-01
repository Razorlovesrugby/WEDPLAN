"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { activeHref, navGroupsFor, type NavEntry, type Viewer } from "@/lib/nav-groups";
import { NavIcon } from "./nav-icon";

const GROUPS_KEY = "wedplan.sidebar.closedGroups";
const DESIGN_KEY = "wedplan.sidebar.designOpen";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // A per-browser convenience; fine to lose.
  }
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`h-3 w-3 shrink-0 transition-transform duration-200 ease-in-out motion-reduce:transition-none ${open ? "" : "-rotate-90"}`}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Height animates by grid rows (0fr to 1fr); a closed body is also taken out of the tab order. */
function Collapse({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  return (
    <div
      id={id}
      className="grid transition-[grid-template-rows] duration-200 ease-in-out motion-reduce:transition-none"
      style={{
        gridTemplateRows: open ? "1fr" : "0fr",
        visibility: open ? "visible" : "hidden",
        transition: `grid-template-rows 200ms ease-in-out, visibility 0s linear ${open ? "0s" : "200ms"}`,
      }}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

const rowBase = "flex h-9 min-w-0 flex-1 items-center gap-3 rounded-[10px] px-3 text-sm transition-colors duration-150";

/**
 * The laptop sidebar (spec 62 §4.1): the groups in `nav-groups.ts`, each
 * collapsible, on the canvas with no border. Today sits first and Settings
 * last, pinned with the wedding and the account. Shown from `md:` up; below
 * that the tab bar takes over. Plain links to real routes, one
 * `<nav aria-label="Main">`, `aria-current` on the lit entry.
 *
 * What is open or closed is remembered per browser (storage can throw, so it
 * falls back to everything open). The group holding the current page stays
 * open. A closed group still shows its entries' badges, summed.
 */
export function Sidebar({
  viewer,
  badges = {},
  search,
  wedding,
  account,
}: {
  viewer: Viewer;
  badges?: Record<string, number>;
  /** The command palette's icon button. */
  search: ReactNode;
  /** The wedding's name and countdown, linking to Today. */
  wedding: ReactNode;
  /** The account row and its menu. */
  account: ReactNode;
}) {
  const pathname = usePathname();
  const groups = navGroupsFor(viewer);
  const current = activeHref(pathname, groups);
  const [closed, setClosed] = useState<string[]>([]);
  const [designOpen, setDesignOpen] = useState(false);

  useEffect(() => {
    try {
      const parsed: unknown = JSON.parse(read(GROUPS_KEY) ?? "[]");
      if (Array.isArray(parsed)) setClosed(parsed.filter((id): id is string => typeof id === "string"));
    } catch {
      // Keep everything open.
    }
    setDesignOpen(read(DESIGN_KEY) === "1");
  }, []);

  // Design's sub-entries open on a Design page, then stay as they were left (spec 62 §4.5).
  const onDesign = current === "/site";
  useEffect(() => {
    if (onDesign) {
      setDesignOpen(true);
      write(DESIGN_KEY, "1");
    }
  }, [onDesign]);

  function toggleGroup(id: string) {
    setClosed((was) => {
      const next = was.includes(id) ? was.filter((x) => x !== id) : [...was, id];
      write(GROUPS_KEY, JSON.stringify(next));
      return next;
    });
  }
  function toggleDesign() {
    setDesignOpen((was) => {
      write(DESIGN_KEY, was ? "0" : "1");
      return !was;
    });
  }

  function renderEntry(entry: NavEntry) {
    const active = entry.href === current;
    const badge = badges[entry.href] ?? 0;
    const children = entry.children;
    const showChildren = children ? designOpen || (entry.href === "/site" && onDesign) : false;
    return (
      <li key={entry.href}>
        <div className="flex items-center gap-1">
          <Link
            href={entry.href}
            aria-current={active ? "page" : undefined}
            className={`${rowBase} ${active ? "bg-app-fill font-medium text-app-ink" : "text-app-ink hover:bg-app-fill/50"}`}
          >
            <NavIcon name={entry.href} className="h-[18px] w-[18px] shrink-0" strokeWidth={1.5} />
            <span className="min-w-0 flex-1 truncate">{entry.label}</span>
            {/* Spec 43: what needs the couple, e.g. Inbox's count. */}
            {badge > 0 ? (
              <span className="text-xs tabular-nums text-app-muted">
                {badge}
                <span className="sr-only"> need you</span>
              </span>
            ) : null}
          </Link>
          {children ? (
            <button
              type="button"
              aria-expanded={showChildren}
              aria-controls={`nav-children-${entry.href.slice(1)}`}
              aria-label={`${entry.label} pages`}
              onClick={toggleDesign}
              className="flex h-9 w-7 shrink-0 items-center justify-center rounded-[10px] text-app-muted hover:bg-app-fill/50"
            >
              <Chevron open={showChildren} />
            </button>
          ) : null}
        </div>
        {children ? (
          <Collapse open={showChildren} id={`nav-children-${entry.href.slice(1)}`}>
            <ul className="space-y-0.5 pt-0.5">
              {children.map((child) => {
                const here =
                  pathname === child.href ||
                  pathname.startsWith(`${child.href}/`) ||
                  (child.matchPrefixes ?? []).some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
                return (
                  <li key={child.href}>
                    <Link
                      href={child.href}
                      aria-current={here ? "page" : undefined}
                      className={`flex h-8 items-center rounded-[10px] pl-7 pr-3 text-sm transition-colors duration-150 ${
                        here ? "bg-app-fill font-medium text-app-ink" : "text-app-muted hover:bg-app-fill/50"
                      }`}
                    >
                      {child.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Collapse>
        ) : null}
      </li>
    );
  }

  const top = groups.filter((group) => group.label === null && group.id === "home");
  const bottom = groups.filter((group) => group.label === null && group.id !== "home");
  const labelled = groups.filter((group) => group.label !== null);

  return (
    <div className="flex h-full w-64 flex-col">
      <div className="flex items-center justify-between px-4 pb-2 pt-4">
        <Link href="/" className="font-app-title text-[28px] leading-8 tracking-[-0.01em] text-app-ink">
          WEDPLAN
        </Link>
        {search}
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-2 pt-4">
        {top.map((group) => (
          <ul key={group.id} className="space-y-0.5">
            {group.entries.map((entry) => renderEntry(entry))}
          </ul>
        ))}
        {labelled.map((group) => {
          const holdsCurrent = group.entries.some((entry) => entry.href === current);
          const open = holdsCurrent || !closed.includes(group.id);
          const hiddenBadges = group.entries.reduce((sum, entry) => sum + (badges[entry.href] ?? 0), 0);
          return (
            <section key={group.id} aria-labelledby={`nav-${group.id}`}>
              <h2 id={`nav-${group.id}`} className="m-0">
                <button
                  type="button"
                  aria-expanded={open}
                  aria-controls={`nav-list-${group.id}`}
                  aria-disabled={holdsCurrent || undefined}
                  onClick={() => {
                    if (!holdsCurrent) toggleGroup(group.id);
                  }}
                  className="flex h-8 w-full items-center justify-between rounded-[10px] px-3 text-[13px] font-normal text-app-muted"
                >
                  <span>{group.label}</span>
                  <span className="flex items-center gap-2">
                    {!open && hiddenBadges > 0 ? (
                      <span className="text-xs tabular-nums">
                        {hiddenBadges}
                        <span className="sr-only"> need you</span>
                      </span>
                    ) : null}
                    <Chevron open={open} />
                  </span>
                </button>
              </h2>
              <Collapse open={open} id={`nav-list-${group.id}`}>
                <ul className="space-y-0.5">
                  {group.entries.map((entry) => renderEntry(entry))}
                </ul>
              </Collapse>
            </section>
          );
        })}
      </nav>

      <div className="space-y-6 px-2 pb-3 pt-4">
        {bottom.map((group) => (
          <ul key={group.id} className="space-y-0.5">
            {group.entries.map((entry) => renderEntry(entry))}
          </ul>
        ))}
        <div className="px-3">{wedding}</div>
        {account}
      </div>
    </div>
  );
}
