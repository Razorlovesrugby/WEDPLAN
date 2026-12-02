"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Toasts (spec 62 §5.10): bottom right, `app-surface`, a check-circle and a
 * 14px message. They stay 4s (paused while hovered or focused), then fade out
 * over 150ms, and stack upwards 8px apart. Announced politely to a screen
 * reader. `useToast()` returns a `toast(message)` function.
 */
type Item = { id: number; message: string; leaving: boolean };
const ToastContext = createContext<((message: string) => void) | null>(null);

const STAY_MS = 4000;
const FADE_MS = 150;

export function useToast(): (message: string) => void {
  const toast = useContext(ToastContext);
  // Outside the provider a toast has nowhere to go; do nothing rather than throw.
  return toast ?? (() => {});
}

function ToastView({ item, onGone }: { item: Item; onGone: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (paused) return;
    timer.current = setTimeout(() => {
      setLeaving(true);
      timer.current = setTimeout(() => onGone(item.id), FADE_MS);
    }, STAY_MS);
    return () => clearTimeout(timer.current);
  }, [paused, item.id, onGone]);

  return (
    <div
      onMouseEnter={() => {
        setPaused(true);
        setLeaving(false);
      }}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => {
        setPaused(true);
        setLeaving(false);
      }}
      onBlur={() => setPaused(false)}
      className={`app-toast flex items-center gap-3 rounded-xl border border-app-line bg-app-surface px-4 py-3 text-sm text-app-ink shadow-[var(--app-shadow-float)] transition-opacity ${leaving ? "opacity-0" : "opacity-100"}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-[18px] w-[18px] shrink-0 text-status-green">
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-3.5-9 2.5 2.5 4.5-5" />
      </svg>
      <span>{item.message}</span>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Item[]>([]);
  const next = useRef(1);
  const toast = useCallback((message: string) => {
    setItems((was) => [...was, { id: next.current++, message, leaving: false }]);
  }, []);
  const remove = useCallback((id: number) => setItems((was) => was.filter((item) => item.id !== id)), []);
  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col items-stretch gap-2 md:inset-x-auto md:bottom-6 md:right-6 md:items-end">
        {items.map((item) => (
          <div key={item.id} className="pointer-events-auto">
            <ToastView item={item} onGone={remove} />
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
