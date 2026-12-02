/**
 * Shown the instant you click a planner nav link, before the destination's
 * data has come back — without it, Next.js renders nothing at all during
 * that wait, which is what made navigation feel stalled. Generic on purpose:
 * it wraps every page under this layout (guests, lists, board, ...) unless
 * one of them defines its own more specific loading.tsx. There is no spinner:
 * grey blocks where the content will be, with a soft shimmer.
 */
export default function PlannerLoading() {
  return (
    <div className="space-y-5" aria-hidden>
      {/* The frame of a Folia-style page (spec 62 §5.14): the title and its description, the actions, then the cards. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="skeleton h-9 w-56 rounded-lg" />
          <div className="skeleton h-4 w-80 max-w-full" />
        </div>
        <div className="skeleton h-10 w-32 rounded-full" />
      </div>
      <div className="card divide-y divide-app-line px-4 py-1">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 py-3">
            <div className="skeleton h-4 w-4 shrink-0 rounded-full" />
            <div className="skeleton h-4 flex-1" style={{ maxWidth: `${70 - i * 6}%` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
