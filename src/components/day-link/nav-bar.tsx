"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * The top bar (spec 54 §5.6): clear while the large title is on screen, then a
 * blurred bar with a small title once it scrolls under.
 */
export function NavBar({ title, back, strip }: { title: string; back?: ReactNode; strip?: ReactNode }) {
  const mark = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const el = mark.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const seen = new IntersectionObserver(([entry]) => setStuck(!entry!.isIntersecting));
    seen.observe(el);
    return () => seen.disconnect();
  }, []);
  return (
    <>
      <div ref={mark} aria-hidden style={{ position: "absolute", height: 28, width: 1 }} />
      <div className={stuck ? "dl-nav stuck" : "dl-nav"}>
        {strip}
        <div className="dl-nav-row">
          <span style={{ display: "flex" }}>{back}</span>
          <span className="dl-nav-title" aria-hidden>{title}</span>
          <span />
        </div>
      </div>
    </>
  );
}
