import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * The planner's buttons (spec 62 §5.3). The look and every state (§5.13) live
 * on `.btn` in globals.css; this picks the variant and sets the busy state.
 * `busy` keeps today's busy words as the children, adds the spinner, sets
 * `aria-busy` and holds the button's width, so nothing beside it moves.
 */
export type ButtonVariant = "primary" | "secondary" | "destructive" | "icon";

export function buttonClass(variant: ButtonVariant = "secondary", extra = ""): string {
  const base = variant === "primary" ? "btn btn-primary" : variant === "destructive" ? "btn btn-destructive" : "btn";
  return `${base}${variant === "icon" ? " !h-10 !w-10 !p-0" : ""}${extra ? ` ${extra}` : ""}`;
}

export function Button({
  variant = "secondary",
  busy = false,
  icon,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  busy?: boolean;
  /** An 18px icon, placed 8px before the label. */
  icon?: ReactNode;
}) {
  return (
    <button
      type={type}
      {...rest}
      disabled={disabled}
      aria-busy={busy || undefined}
      className={buttonClass(variant, className)}
    >
      {busy ? null : icon}
      {children}
    </button>
  );
}

/**
 * Two or more buttons sharing one pill, split by a 1px divider ("Import Guest
 * List | + Add Guest", "Locations | +"). Pass `Button`s as children.
 */
export function ButtonGroup({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="group"
      className={`inline-flex items-stretch overflow-hidden rounded-full border border-app-line bg-app-surface [&>.btn]:rounded-none [&>.btn]:border-0 [&>.btn+.btn]:border-l [&>.btn+.btn]:border-app-line [&>.btn-primary+.btn]:border-white/20 [&>.btn-primary]:border-white/20 ${className}`}
    >
      {children}
    </div>
  );
}
