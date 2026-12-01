"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * A dialog for a small, quick edit (spec 62 §5.12); a big edit stays in the
 * inspector (spec 44). Built on the native `<dialog>` opened with
 * `showModal()`, which traps focus, makes the page behind inert, closes on
 * Esc and returns focus to whatever opened it. Centred on a 40% black scrim
 * from `md:` up and a bottom sheet below it.
 *
 * `onClose` runs for Esc, the × and a click on the scrim; the caller owns
 * `open`. The footer takes the screen's own buttons: the destructive one on
 * the left and the primary one on the right.
 */
export function Dialog({
  open,
  onClose,
  title,
  subtitle,
  footer,
  width = 560,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  subtitle?: ReactNode;
  footer?: ReactNode;
  /** Max width in px from md: up. */
  width?: number;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="app-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className="app-dialog m-auto w-full max-w-full rounded-t-2xl border-0 bg-app-surface p-0 text-app-ink shadow-[var(--app-shadow-float)] backdrop:bg-black/40 max-md:mb-0 max-md:max-h-[90dvh] md:rounded-2xl"
      style={{ maxWidth: `min(${width}px, 100%)` }}
    >
      {open ? (
        <>
          <div className="flex items-start justify-between gap-4 px-6 pt-6">
            <div className="min-w-0">
              <h2 id="app-dialog-title" className="text-xl font-semibold">
                {title}
              </h2>
              {subtitle ? <p className="mt-0.5 text-sm text-app-muted">{subtitle}</p> : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="-mr-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-app-muted hover:bg-app-fill/60 hover:text-app-ink"
            >
              <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" className="h-[18px] w-[18px]">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          <div className="px-6 py-6">{children}</div>
          {footer ? <div className="flex items-center justify-between gap-3 border-t border-app-line px-6 py-4">{footer}</div> : null}
        </>
      ) : null}
    </dialog>
  );
}
