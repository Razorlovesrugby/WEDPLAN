"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

/**
 * A button that opens a floating panel (spec 62 §5.14: fade and scale from
 * 98%, 150ms). Closes on Esc (focus returns to the button), on a click or
 * touch outside, and on Tab leaving it. Not modal: the page behind stays live,
 * which is what a filter popover wants. The panel is a labelled `dialog`.
 */
export function Popover({
  label,
  trigger,
  children,
  align = "left",
  buttonClassName = "btn",
  panelClassName = "",
}: {
  /** The accessible name of the button and of the panel. */
  label: string;
  /** What the button shows. */
  trigger: ReactNode;
  children: ReactNode;
  align?: "left" | "right";
  buttonClassName?: string;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    const node = root.current;
    node?.addEventListener("focusout", onFocusOut);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      node?.removeEventListener("focusout", onFocusOut);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="dialog"
        aria-label={label}
        className={buttonClassName}
        onClick={() => setOpen((was) => !was)}
      >
        {trigger}
      </button>
      {open ? (
        <div
          id={id}
          role="dialog"
          aria-label={label}
          className={`app-popover absolute top-full z-40 mt-2 max-w-[calc(100vw-2rem)] rounded-xl border border-app-line bg-app-surface p-3 shadow-[var(--app-shadow-float)] ${
            align === "right" ? "right-0 origin-top-right" : "left-0 origin-top-left"
          } ${panelClassName}`}
        >
          {children}
        </div>
      ) : null}
    </div>
  );
}
