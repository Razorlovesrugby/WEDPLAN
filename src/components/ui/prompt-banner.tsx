import type { ReactNode } from "react";

/**
 * One suggested next step per page (spec 62 §5.9): a green box with a title
 * over a description on the left and a small rounded action on the right.
 * Pass the action as a link or button using `promptActionClass`.
 */
export const promptActionClass =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-callout-green-button md:h-8 px-3 text-sm font-medium text-white transition-opacity duration-150 hover:opacity-90";

export function PromptBanner({ title, description, action }: { title: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-callout-green-border bg-callout-green-bg px-4 py-3">
      <div className="min-w-0">
        <p className="text-base font-semibold text-app-ink">{title}</p>
        {description ? <p className="text-sm text-app-muted">{description}</p> : null}
      </div>
      {/* On a phone the button moves under the text, full width. */}
      {action ? <div className="max-md:w-full max-md:[&>*]:w-full max-md:[&>*]:justify-center">{action}</div> : null}
    </div>
  );
}
