"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** A horizontal, snap-scrolling row of cards with previous / next arrows. */
export function ShelfRail({ children, head }: { children: ReactNode; head: ReactNode }) {
  const track = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setEdge({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 8 });
    update();
    el.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      el.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const move = (dir: 1 | -1) => {
    const el = track.current;
    const card = el?.firstElementChild as HTMLElement | null;
    if (!el || !card) return;
    el.scrollBy({ left: dir * (el.clientWidth + 20), behavior: "smooth" });
  };

  return (
    <>
      <div className="wrap home-head home-shelf-head">
        {head}
        <div className="home-shelf-arrows">
          <button type="button" onClick={() => move(-1)} disabled={edge.start} aria-label="Previous">←</button>
          <button type="button" onClick={() => move(1)} disabled={edge.end} aria-label="Next">→</button>
        </div>
      </div>
      <div className="wrap home-shelf-track" ref={track}>
        {children}
      </div>
    </>
  );
}
