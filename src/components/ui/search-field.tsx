import type { InputHTMLAttributes } from "react";

/**
 * The search field (spec 62 §5.6): full width, 44px, fully rounded, on
 * `app-fill` with no border and an 18px magnifier. Focus adds a 2px
 * `app-primary` ring at 30%. Pass `aria-label` or a visible label elsewhere.
 */
export function SearchField({ className = "", ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  return (
    <div className={`relative w-full ${className}`}>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-app-faint"
      >
        <path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM20 20l-4.6-4.6" />
      </svg>
      <input
        type="search"
        {...rest}
        className="h-10 w-full rounded-full md:h-11 border-0 bg-app-fill pl-11 pr-4 text-sm text-app-ink outline-none transition-shadow duration-150 placeholder:text-app-faint focus:ring-2 focus:ring-app-primary/30"
      />
    </div>
  );
}
