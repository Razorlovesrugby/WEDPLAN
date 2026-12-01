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

const STORAGE_KEY = "wedplan.sidebar.collapsed";

type PanelContextValue = {
  setTitle: (pathname: string, title: string | null) => void;
  setFullBleed: (on: boolean) => void;
};
const PanelContext = createContext<PanelContextValue | null>(null);

/**
 * A detail page names itself in the breadcrumb (spec 62 §5.1): a guest's
 * name, a list's title. Render it anywhere in the page; it renders nothing.
 */
export function BreadcrumbTitle({ title }: { title: string }) {
  const panel = useContext(PanelContext);
  const pathname = usePathname();
  useEffect(() => {
    panel?.setTitle(pathname, title);
    return () => panel?.setTitle(pathname, null);
  }, [panel, pathname, title]);
  return null;
}

/**
 * Canvas screens (spec 62 §4.3) give the whole panel to the canvas: no
 * breadcrumb and no padding while this is mounted. Renders nothing.
 */
export function FullBleed() {
  const panel = useContext(PanelContext);
  useEffect(() => {
    panel?.setFullBleed(true);
    return () => panel?.setFullBleed(false);
  }, [panel]);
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
  const router = useRouter();

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(STORAGE_KEY) === "1");
    } catch {
      // Keep the default.
    }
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
  });

  function toggle() {
    setCollapsed((was) => {
      const next = !was;
      try {
        window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      } catch {
        // A per-browser convenience; fine to lose.
      }
      return next;
    });
  }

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
  const panel = useMemo(() => ({ setTitle, setFullBleed }), [setTitle]);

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
          className="app-shell-sidebar hidden shrink-0 overflow-hidden transition-[width] duration-200 ease-in-out motion-reduce:transition-none md:block"
          style={{
            width: collapsed ? 0 : 256,
            visibility: collapsed ? "hidden" : "visible",
            transition: `width 200ms ease-in-out, visibility 0s linear ${collapsed ? "200ms" : "0s"}`,
          }}
        >
          {sidebar}
        </aside>
        <div className={`app-shell-region min-w-0 flex-1 md:h-dvh md:py-2 md:pr-2 ${collapsed ? "md:pl-2" : ""}`}>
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
                    aria-label={collapsed ? "Show sidebar" : "Hide sidebar"}
                    aria-controls="sidebar"
                    aria-expanded={!collapsed}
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
