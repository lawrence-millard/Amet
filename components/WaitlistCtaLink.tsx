"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trackLandingEvent } from "@/lib/track-landing-event";

// The landing page has exactly one conversion point. Every other call to
// action links here, counts a click, and puts keyboard focus on the email field.
export function WaitlistCtaLink({
  source,
  className,
  children,
}: {
  source: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href="/#waitlist"
      className={className}
      onClick={(event) => {
        trackLandingEvent("waitlist_cta_click", source);
        const input = document.querySelector<HTMLInputElement>(
          '#waitlist input[type="email"]',
        );
        if (input) {
          event.preventDefault();
          const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
          input.scrollIntoView({ behavior, block: "center" });
          input.focus({ preventScroll: true });
        }
      }}
    >
      {children}
    </Link>
  );
}
