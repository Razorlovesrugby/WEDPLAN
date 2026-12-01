import type { ReactNode } from "react";

/** A card (spec 62 §5.7): `app-surface`, hairline border, 12px radius, the card shadow. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}

/** A card's 48px header: an 8px colour dot, the title at 16px/600, a count in "(0)", and a rule under it. */
export function CardHeader({
  title,
  count,
  dotClassName = "bg-app-faint",
  actions,
}: {
  title: ReactNode;
  count?: number;
  /** A background colour class for the dot, e.g. "bg-status-green". */
  dotClassName?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex h-12 items-center gap-2 border-b border-app-line px-4">
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${dotClassName}`} />
      <h2 className="min-w-0 truncate text-base font-semibold text-app-ink">{title}</h2>
      {count !== undefined ? <span className="text-sm text-app-muted">({count})</span> : null}
      {actions ? <div className="ml-auto flex items-center gap-2">{actions}</div> : null}
    </div>
  );
}
