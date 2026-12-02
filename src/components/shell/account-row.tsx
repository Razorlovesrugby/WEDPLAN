import Link from "next/link";
import { signOut } from "@/server/actions/auth";

/**
 * The sidebar's account row (spec 62 §4.1): initials on `app-fill`, the name
 * over the email, and a chevron that opens today's account menu above it.
 * A native `<details>`, like `AccountMenu`, so it works without JavaScript.
 * The menu keeps every item the header's had: Account settings (the couple
 * only) and Sign out.
 */
export function AccountRow({ email, canOpenSettings }: { email: string | null; canOpenSettings: boolean }) {
  const name = (email ? email.split("@")[0] : null) ?? "Account";
  const initials = name.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?";
  return (
    <details className="relative">
      <summary
        aria-label="Account"
        className="flex cursor-pointer list-none items-center gap-3 rounded-[10px] px-3 py-1.5 hover:bg-app-fill/50 [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-app-fill text-sm font-medium text-app-ink">
          {initials}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-app-ink">{name}</span>
          {email ? <span className="block truncate text-xs text-app-muted">{email}</span> : null}
        </span>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 shrink-0 text-app-muted">
          <path d="m8 9 4-4 4 4M8 15l4 4 4-4" />
        </svg>
      </summary>
      <div className="absolute inset-x-0 bottom-full z-40 mb-1 rounded-xl border border-app-line bg-app-surface p-1 text-sm shadow-[var(--app-shadow-float)]">
        {canOpenSettings ? (
          <Link href="/settings#account" className="block rounded-lg px-3 py-1.5 hover:bg-app-fill/60">
            Account settings
          </Link>
        ) : null}
        <form action={signOut}>
          <button type="submit" className="block w-full rounded-lg px-3 py-1.5 text-left hover:bg-app-fill/60">
            Sign out
          </button>
        </form>
      </div>
    </details>
  );
}
