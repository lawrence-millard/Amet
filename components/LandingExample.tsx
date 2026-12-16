"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeToReducedMotion(callback: () => void) {
  const query = window.matchMedia(REDUCED_MOTION_QUERY);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function getReducedMotion() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getServerReducedMotion() {
  return false;
}

export function LandingExample() {
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(true);
  const reducedMotion = useSyncExternalStore(subscribeToReducedMotion, getReducedMotion, getServerReducedMotion);
  const visiblePhase = reducedMotion ? 2 : phase;

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timer = window.setInterval(() => {
      setPhase((current) => (current + 1) % 3);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [playing, reducedMotion]);

  const showReceipt = () => {
    setPlaying(false);
    setPhase(2);
  };

  return (
    <figure className="min-w-0 text-left">
      <figcaption className="flex items-center justify-between gap-4 border-b border-foreground pb-3 font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">
        <span>Worked example / 01 receipt</span>
        <span className="text-success-foreground">Ready</span>
      </figcaption>
      <div className="border-b border-border py-5">
        <p className="text-meta leading-relaxed text-muted-foreground">Sample meeting · Pasted transcript · Not a customer meeting</p>
        <h2 className="mt-4 max-w-lg font-heading text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.08] tracking-[-0.035em] text-foreground">
          What did we decide for existing customers?
        </h2>
      </div>

      <div className="min-h-[11.5rem] border-b border-border py-5 sm:min-h-[10.5rem]">
        <p className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Answer / grounded in the transcript</p>
        <div
          aria-hidden={visiblePhase === 0}
          className={`transition-opacity duration-300 ${visiblePhase === 0 ? "opacity-0" : "opacity-100"}`}
        >
          <p className="mt-3 max-w-lg text-lead leading-relaxed text-foreground">
            They keep the $12 price for two billing cycles.
          </p>
          <button
            type="button"
            tabIndex={visiblePhase === 0 ? -1 : 0}
            onClick={showReceipt}
            onFocus={() => setPlaying(false)}
            aria-controls="hero-receipt-passage"
            aria-expanded={visiblePhase === 2}
            className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-sm border-b border-success-foreground px-0 py-1 text-ui font-medium text-success-foreground outline-none transition-colors hover:bg-success/8 focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visiblePhase === 2 ? "Receipt highlighted" : "Show the receipt"} · 0:52 ↗
          </button>
        </div>
      </div>

      <div className="py-5">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">From the transcript</h3>
          {!playing && !reducedMotion && (
            <button
              type="button"
              onClick={() => { setPhase(0); setPlaying(true); }}
              className="rounded-sm font-mono text-meta text-muted-foreground underline decoration-border underline-offset-4 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              Replay
            </button>
          )}
        </div>
        <div className="mt-3 border-y border-border">
          <div className="grid grid-cols-[2.5rem_1fr] gap-3 border-b border-border py-4 text-ui-sm leading-relaxed text-muted-foreground">
            <span className="font-mono text-meta">1:22</span>
            <p>Team-tier packaging waits for customer research on SSO demand.</p>
          </div>
          <div
            id="hero-receipt-passage"
            className={`-mx-3 grid grid-cols-[2.5rem_1fr] gap-3 border-l-2 px-3 py-4 text-ui-sm leading-relaxed transition-colors duration-300 ${visiblePhase === 2 ? "border-success-foreground bg-success/8 text-foreground" : "border-transparent text-muted-foreground"}`}
          >
            <span className={`font-mono text-meta ${visiblePhase === 2 ? "text-success-foreground" : ""}`}>0:52</span>
            <p>“Existing customers keep 12 dollars for two billing cycles. That is the decision.” <span className="text-muted-foreground">— Felix</span></p>
          </div>
        </div>
        <p className="mt-4 text-meta leading-relaxed text-muted-foreground">Every answer points back to the exact passage. Nothing added.</p>
      </div>
    </figure>
  );
}
