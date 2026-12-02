import type { ReactNode } from "react";

/**
 * Nothing here yet (spec 62 §5.8). Centred: one 16px `app-muted` line, an
 * optional second line, then the primary action if there is one obvious one.
 * `compact` is the one-line 14px `app-faint` form for inside a board column.
 */
export function EmptyState({
  title,
  detail,
  action,
  compact = false,
}: {
  title: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  if (compact) return <p className="py-6 text-center text-sm text-app-faint">{title}</p>;
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-4 py-12 text-center">
      <p className="text-base text-app-muted">{title}</p>
      {detail ? <p className="text-sm text-app-faint">{detail}</p> : null}
      {action ? <div className="mt-4 max-md:w-full max-md:[&>*]:w-full">{action}</div> : null}
    </div>
  );
}
