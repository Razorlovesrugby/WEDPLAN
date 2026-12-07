"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { activeTabHref } from "@/lib/active-tab";
import type { SubTab } from "@/lib/nav-tabs";

export type Segment = SubTab & { icon?: ReactNode };

/** Where the active link sits inside the row, so the pill or underline can slide to it. */
function useActiveBox(activeKey: string | undefined) {
  const row = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = row.current?.querySelector<HTMLElement>("[aria-current='page']");
      setBox(el ? { left: el.offsetLeft, width: el.offsetWidth } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [activeKey]);
  return { row, box };
}

/**
 * The view switcher (spec 62 §5.4): segments inside a bordered pill, the
 * active one an `app-toggle-active` pill with white text that slides to the
 * new segment (200ms). Plain links to real routes, so Back and
 * bookmarks land on the same view. `light` is the white-on-fill variant for
 * date ranges.
 */
export function ViewSwitcher({ tabs, light = false, label = "Views" }: { tabs: readonly Segment[]; light?: boolean; label?: string }) {
  const active = activeTabHref(tabs, usePathname());
  const { row, box } = useActiveBox(active);
  return (
    <nav aria-label={label} className="mb-4">
      <div
        ref={row}
        className={`relative flex w-full gap-0.5 rounded-full p-1 md:inline-flex md:w-auto md:max-w-full ${tabs.length >= 5 ? "overflow-x-auto" : ""} ${
          light ? "bg-app-fill" : "border border-app-line bg-app-surface"
        }`}
      >
        {box ? (
          <span
            aria-hidden
            className={`absolute bottom-1 left-0 top-1 rounded-full transition-[transform,width] duration-200 ease-out motion-reduce:duration-150 ${
              light ? "bg-app-surface shadow-[var(--app-shadow-card)]" : "bg-app-toggle-active"
            }`}
            style={{ width: box.width, transform: `translateX(${box.left}px)` }}
          />
        ) : null}
        {tabs.map((tab) => {
          const on = tab.href === active;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              className={`relative z-10 flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 text-sm font-medium transition-colors duration-150 md:h-8 md:flex-none md:justify-start md:gap-2 md:px-4 ${
                on ? (light ? "text-app-ink" : "text-white") : "text-app-muted hover:text-app-ink"
              }`}
            >
              {tab.icon}
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * Underline tabs (spec 62 §5.5): 16px labels 24px apart over a 1px rule, the
 * active tab `app-ink` with a 2px `app-primary` underline that slides and
 * resizes to it (200ms). For a different part of a section, not a different
 * view of the same thing.
 */
export function UnderlineTabs({
  tabs,
  label = "Sections",
  activeHref,
}: {
  tabs: readonly SubTab[];
  label?: string;
  /** Which tab is current when the page knows (tabs that differ by `?query`, not by route). */
  activeHref?: string;
}) {
  const pathname = usePathname();
  const active = activeHref ?? activeTabHref(tabs, pathname);
  const { row, box } = useActiveBox(active);
  // On a phone the row scrolls sideways; bring the current tab into view (spec 68 A3).
  // Scroll the row alone: `scrollIntoView` also scrolls every scrolling ancestor,
  // which moved the whole content panel (spec 70).
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>("[aria-current='page']");
    if (row.current && el) row.current.scrollLeft = el.offsetLeft - (row.current.clientWidth - el.offsetWidth) / 2;
  }, [active, row]);
  return (
    <nav aria-label={label} className="mb-4 border-b border-app-line">
      <div ref={row} className="relative flex max-w-full gap-6 overflow-x-auto">
        {tabs.map((tab) => {
          const on = tab.href === active;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={on ? "page" : undefined}
              className={`whitespace-nowrap pb-3 pt-3 text-base md:pt-1 transition-colors duration-150 ${on ? "font-medium text-app-ink" : "text-app-muted hover:text-app-ink"}`}
            >
              {tab.label}
            </Link>
          );
        })}
        {box ? (
          <span
            aria-hidden
            className="absolute bottom-0 left-0 h-0.5 rounded-full bg-app-primary transition-[transform,width] duration-200 ease-out motion-reduce:duration-150"
            style={{ width: box.width, transform: `translateX(${box.left}px)` }}
          />
        ) : null}
      </div>
    </nav>
  );
}
