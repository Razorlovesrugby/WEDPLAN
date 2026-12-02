"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { breadcrumbFor } from "@/lib/breadcrumb";
import { usePanelContext } from "./shell-frame";

/**
 * The phone's pinned title bar (spec 68 A1), below `md:`. Top-level pages show
 * the wedding name over its countdown on the left; a detail page (a guest, a
 * list) shows a back chevron with its parent's name instead. Once the page's
 * large title scrolls away the bar shows it small and centred. Search and the
 * account circle stay on the right.
 */
export function PhoneBar({ left, right }: { left: ReactNode; right: ReactNode }) {
  const pathname = usePathname();
  const panel = usePanelContext();
  const crumbs = breadcrumbFor(pathname, panel?.titles ?? {});
  // Home › Section › Item: the section is the parent.
  const parent = crumbs.length >= 3 ? crumbs[1] : null;
  const collapsed = panel?.phoneTitle ?? null;

  return (
    <header
      className="sticky top-0 z-20 border-b border-app-line bg-app-surface/80 backdrop-blur-xl backdrop-saturate-150 md:hidden"
      style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}
    >
      <div className="relative mx-auto flex min-h-12 max-w-6xl items-center justify-between gap-3 px-4 py-1.5">
        <div className={`min-w-0 transition-opacity duration-150 ${collapsed && !parent ? "opacity-0" : "opacity-100"}`}>
          {parent && parent.href ? (
            <Link href={parent.href} className="inline-flex min-h-11 items-center gap-1 text-[15px] text-app-primary">
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0">
                <path d="m15 6-6 6 6 6" />
              </svg>
              <span className="truncate">{parent.label}</span>
            </Link>
          ) : (
            left
          )}
        </div>
        {collapsed ? (
          <p aria-hidden className="pointer-events-none absolute inset-x-24 truncate text-center text-[17px] font-semibold text-app-ink">
            {collapsed}
          </p>
        ) : null}
        <div className="flex shrink-0 items-center">
          {/* A page's one primary action, as a round + (spec 68 A1): see `PhoneAction`. */}
          <span id="phone-bar-action" className="flex items-center" />
          {right}
        </div>
      </div>
    </header>
  );
}

/**
 * A page's one primary action as a 36px round `app-primary` + in the phone
 * title bar (spec 68 A1), through a portal into the bar's slot. Renders
 * nothing from `md:` up, where the action stays in the page header. Give it
 * `href` for a link or `onClick` for a button; `label` is its accessible name.
 */
export function PhoneAction({ label, href, onClick }: { label: string; href?: string; onClick?: () => void }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => setSlot(document.getElementById("phone-bar-action")), []);
  if (!slot) return null;
  const className =
    "flex h-9 w-9 items-center justify-center rounded-full bg-app-primary text-2xl leading-none text-white active:opacity-80 md:hidden";
  return createPortal(
    href ? (
      <Link href={href} aria-label={label} className={className}>
        <span aria-hidden>+</span>
      </Link>
    ) : (
      <button type="button" aria-label={label} onClick={onClick} className={className}>
        <span aria-hidden>+</span>
      </button>
    ),
    slot,
  );
}
