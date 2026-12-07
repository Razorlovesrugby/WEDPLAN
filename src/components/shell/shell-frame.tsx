"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { InspectorProvider } from "./inspector";
import { ToastProvider } from "@/components/ui/toast";
import { OPEN_SHORTCUTS_EVENT, openPalette } from "./command-palette";
import { breadcrumbFor } from "@/lib/breadcrumb";
import { isTypingTarget, shortcutFor } from "@/lib/shortcuts";
import { appTitle, appUi } from "@/lib/fonts/planner";
import { useMediaQuery } from "@/components/ui/use-media-query";

const STORAGE_KEY = "wedplan.sidebar.collapsed";

type PanelContextValue = {
  setTitle: (pathname: string, title: string | null) => void;
  setFullBleed: (on: boolean) => void;
  /** The phone title bar's collapsed title: set once the large title has scrolled away (spec 68 A1). */
  phoneTitle: string | null;
  setPhoneTitle: (title: string | null) => void;
  /** Detail pages' own titles, for the back chevron's parent and the breadcrumb. */
  titles: Record<string, string>;
};
const PanelContext = createContext<PanelContextValue | null>(null);

export function usePanelContext(): PanelContextValue | null {
  return useContext(PanelContext);
}

/**
 * Tells the phone's title bar when a page's large title has scrolled out of
 * view, so the bar can show the title small and centred in its place
 * (spec 68 A1). Watches the element with `id="page-title"`. Renders nothing.
 */
export function PhoneTitle({ title }: { title: string }) {
  // The setter is stable; the context value is not (it carries the title), so depend on the setter alone.
  const setPhoneTitle = useContext(PanelContext)?.setPhoneTitle;
  useEffect(() => {
    const target = document.getElementById("page-title");
    if (!target || !setPhoneTitle) return;
    const observer = new IntersectionObserver(
      ([entry]) => setPhoneTitle(entry && !entry.isIntersecting && entry.boundingClientRect.top < 0 ? title : null),
      // The pinned bar is about 52px tall: the title has collapsed once it slides under it.
      { rootMargin: "-56px 0px 0px 0px" },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
      setPhoneTitle(null);
    };
  }, [setPhoneTitle, title]);
  return null;
}

/**
 * A detail page names itself in the breadcrumb (spec 62 §5.1): a guest's
 * name, a list's title. Render it anywhere in the page; it renders nothing.
 */
export function BreadcrumbTitle({ title }: { title: string }) {
  // Depend on the stable setter, not the context value: setting a title changes
  // the value, so depending on it re-ran this effect forever (spec 70 F1).
  const setTitle = useContext(PanelContext)?.setTitle;
  const pathname = usePathname();
  useEffect(() => {
    if (!setTitle) return;
    setTitle(pathname, title);
    return () => setTitle(pathname, null);
  }, [setTitle, pathname, title]);
  return null;
}

/**
 * Canvas screens (spec 62 §4.3) give the whole panel to the canvas: no
 * breadcrumb and no padding while this is mounted. Renders nothing.
 */
export function FullBleed() {
  // The setter is stable; the context value is not (spec 70 F1).
  const setFullBleed = useContext(PanelContext)?.setFullBleed;
  useEffect(() => {
    if (!setFullBleed) return;
    setFullBleed(true);
    return () => setFullBleed(false);
  }, [setFullBleed]);
  return null;
}

function Breadcrumb({ titles }: { titles: Record<string, string> }) {
  const pathname = usePathname();
  const crumbs = breadcrumbFor(pathname, titles);
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-[15px] leading-5">
        {crumbs.map((crumb, index) => (
          <li key={`${index}-${crumb.label}`} className="flex min-w-0 items-center gap-1.5">
            {index > 0 ? (
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 shrink-0 text-app-faint">
                <path d="m9 6 6 6-6 6" />
              </svg>
            ) : null}
            {crumb.href ? (
              <Link href={crumb.href} className="truncate text-app-muted hover:text-app-ink">
                {crumb.label}
              </Link>
            ) : (
              <span aria-current="page" className="truncate text-app-ink">
                {crumb.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/**
 * The frame from `md:` up (spec 62 §4.1): the sidebar on the canvas, then the
 * content panel, which scrolls on its own and holds the inspector. The sidebar
 * can be hidden (spec 41 Q6), remembered per browser. Storage can throw or
 * come back empty (private windows, blocked site data), so every read and
 * write is guarded and the default is "shown". Below `md:` the page scrolls as
 * it always has and the tab bar takes over.
 */
export function ShellFrame({
  sidebar,
  canOpenSettings = true,
  children,
}: {
  sidebar: ReactNode;
  /** A planner login can't open Settings, so ⌘, does nothing for them. */
  canOpenSettings?: boolean;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [fullBleed, setFullBleed] = useState(false);
  const [phoneTitle, setPhoneTitle] = useState<string | null>(null);
  // Tablet portrait (768–1023px): the sidebar is a slide-over drawer, closed until the toggle opens it (spec 68 A5).
  const [drawerOpen, setDrawerOpen] = useState(false);
  const pathname = usePathname();
  const tablet = useMediaQuery("(min-width: 768px) and (max-width: 1023px)", false);
  const sidebarShown = tablet ? drawerOpen : !collapsed;
  const router = useRouter();

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // Keep the default.
    }
  }, []);

  useEffect(() => setDrawerOpen(false), [pathname]);
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  // Stable, so the shortcut listener below isn't re-added on every render.
  const toggle = useCallback(() => {
    // On a tablet in portrait the toggle opens and closes the drawer; the docked choice is left alone.
    if (window.matchMedia("(min-width: 768px) and (max-width: 1023px)").matches) {
      setDrawerOpen((was) => !was);
      return;
    }
    setCollapsed((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // A per-browser convenience; fine to lose.
      }
      return next;
    });
  }, []);

  // The keyboard shortcuts (spec 46). Esc is handled by whatever is open.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = shortcutFor(event, isTypingTarget(event.target as HTMLElement | null));
      if (!action) return;
      if (action === "settings" && !canOpenSettings) return;
      event.preventDefault();
      if (action === "palette") openPalette();
      else if (action === "settings") router.push("/settings");
      else if (action === "sidebar") toggle();
      else window.dispatchEvent(new Event(OPEN_SHORTCUTS_EVENT));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canOpenSettings, router, toggle]);

  const setTitle = useCallback((pathname: string, title: string | null) => {
    setTitles((was) => {
      if (title === null) {
        if (!(pathname in was)) return was;
        const { [pathname]: _gone, ...rest } = was;
        return rest;
      }
      return was[pathname] === title ? was : { ...was, [pathname]: title };
    });
  }, []);
  const panel = useMemo(() => ({ setTitle, setFullBleed, phoneTitle, setPhoneTitle, titles }), [setTitle, phoneTitle, titles]);

  return (
    <PanelContext.Provider value={panel}>
      <div
        data-planner
        data-density="comfortable"
        className={`${appUi.variable} ${appTitle.variable} app-shell min-h-dvh overflow-x-clip md:flex md:h-dvh md:overflow-hidden md:bg-app-canvas`}
      >
        <ToastProvider>
        <aside
          id="sidebar"
          aria-label="Sidebar"
          className={`app-shell-sidebar hidden shrink-0 overflow-hidden transition-[width] duration-200 ease-in-out motion-reduce:transition-none md:block md:max-lg:fixed md:max-lg:inset-y-0 md:max-lg:left-0 md:max-lg:z-50 md:max-lg:!w-64 md:max-lg:bg-app-canvas md:max-lg:shadow-[var(--app-shadow-float)] md:max-lg:transition-transform md:max-lg:duration-200 ${
            drawerOpen ? "md:max-lg:translate-x-0 md:max-lg:!visible" : "md:max-lg:-translate-x-full md:max-lg:!invisible"
          }`}
          style={{
            width: collapsed ? 0 : 256,
            visibility: collapsed ? "hidden" : "visible",
            transition: `width 200ms ease-in-out, transform 200ms ease-in-out, visibility 0s linear ${collapsed ? "200ms" : "0s"}`,
          }}
        >
          {sidebar}
        </aside>
        {drawerOpen ? (
          <button
            type="button"
            aria-label="Close the sidebar"
            tabIndex={-1}
            className="fixed inset-0 z-40 hidden cursor-default bg-black/30 md:max-lg:block"
            onClick={() => setDrawerOpen(false)}
          />
        ) : null}
        <div className={`app-shell-region min-w-0 flex-1 md:h-dvh md:py-2 md:pr-2 md:max-lg:pl-2 ${collapsed ? "md:pl-2" : ""}`}>
          <div
            data-full-bleed={fullBleed || undefined}
            className="app-shell-panel group/panel md:flex md:h-full md:overflow-hidden md:rounded-xl md:border md:border-app-line md:bg-app-panel"
          >
            {/* The side panel (spec 44) docks inside the panel, on its right edge, from lg: up. */}
            <InspectorProvider>
              <div className="min-w-0 flex-1 md:flex md:min-h-0 md:flex-col">
                <div className="app-shell-panel-header hidden h-14 shrink-0 items-center gap-3 px-6 md:flex">
                  <button
                    type="button"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-app-muted hover:bg-app-fill/60 hover:text-app-ink"
                    aria-label={sidebarShown ? "Hide sidebar" : "Show sidebar"}
                    aria-controls="sidebar"
                    aria-expanded={sidebarShown}
                    onClick={toggle}
                  >
                    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px]">
                      <path d="M4 5.5h16v13H4v-13ZM9.5 5.5v13" />
                    </svg>
                  </button>
                  {fullBleed ? null : (
                    <>
                      <span aria-hidden className="h-5 w-px bg-app-line" />
                      <Breadcrumb titles={titles} />
                    </>
                  )}
                </div>
                <div className="app-shell-scroll md:min-h-0 md:flex-1 md:overflow-y-auto">{children}</div>
              </div>
            </InspectorProvider>
          </div>
        </div>
        </ToastProvider>
      </div>
    </PanelContext.Provider>
  );
}
