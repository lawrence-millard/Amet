"use client";

import Link from "next/link";
import type { ReactNode } from "react";

import { trackLandingEvent } from "@/lib/track-landing-event";

// The landing page has exactly one conversion point: the waitlist form in the
// hero. Every other call to action links here, counts a click, and puts the
// keyboard focus on the email field.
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
          input.scrollIntoView({ behavior: "smooth", block: "center" });
          input.focus({ preventScroll: true });
        }
      }}
    >
      {children}
    </Link>
  );
}
