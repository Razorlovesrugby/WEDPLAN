import { activeHref, navGroupsFor, type NavEntry } from "./nav-groups";
import { DESIGN_TABS, GUESTS_TABS, REGISTRY_TABS, RUN_SHEET_TABS, TASKS_TABS, type SubTab } from "./nav-tabs";

/**
 * The trail above a planner page (spec 62 §5.1): "Home" › the section › the
 * item. Ancestors carry an `href`; the current page does not.
 *
 * Built on `nav-groups.ts` so it can't name a place the sidebar doesn't. A
 * detail page passes its own title (a guest's name, a list's title) in
 * `titles`, keyed by pathname; anything else is named by the section's tab
 * for that path, or failing that by its last word.
 */
export type Crumb = { label: string; href: string | null };

const TABS: readonly SubTab[] = [...DESIGN_TABS, ...GUESTS_TABS, ...REGISTRY_TABS, ...RUN_SHEET_TABS, ...TASKS_TABS];

const ID_LIKE = /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)$/i;

function tabLabel(pathname: string): string | null {
  const exact = TABS.find((tab) => tab.href === pathname);
  if (exact) return exact.label;
  const prefixed = TABS.find((tab) => tab.matchPrefixes?.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)));
  return prefixed?.label ?? null;
}

function lastWord(pathname: string): string {
  const last = pathname.split("/").filter(Boolean).pop() ?? "";
  if (last === "" || ID_LIKE.test(last)) return "Details";
  const words = last.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function breadcrumbFor(pathname: string, titles: Readonly<Record<string, string>> = {}): Crumb[] {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  if (path === "/") return [{ label: "Home", href: null }];

  const home: Crumb = { label: "Home", href: "/" };
  const href = activeHref(path, navGroupsFor("couple"));
  const entry: NavEntry | undefined = navGroupsFor("couple")
    .flatMap((group) => group.entries)
    .find((candidate) => candidate.href === href);
  if (!entry) return [home, { label: titles[path] ?? lastWord(path), href: null }];

  if (path === entry.href) return [home, { label: titles[path] ?? entry.label, href: null }];

  const item = titles[path] ?? tabLabel(path) ?? lastWord(path);
  // "Shot list › Shot list" says nothing twice.
  if (item === entry.label) return [home, { label: entry.label, href: null }];
  return [home, { label: entry.label, href: entry.href }, { label: item, href: null }];
}
