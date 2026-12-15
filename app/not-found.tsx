import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The requested Amet page could not be found.",
};

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="relative flex flex-1 items-center overflow-hidden">
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
            backgroundSize: "64px 64px",
          }}
          aria-hidden="true"
        />
        <section className="relative mx-auto w-full max-w-app px-5 py-16 sm:px-6 lg:px-10">
          <Card className="mx-auto max-w-3xl px-6 py-12 text-center shadow-overlay sm:px-12 sm:py-16">
            <div className="mx-auto flex size-16 items-center justify-center rounded-2xl border border-border bg-muted text-muted-foreground" aria-hidden="true">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 3h9l5 5v13H5V3zM14 3v5h5M8 12h5M8 16h3" />
                <path d="M14 15a2 2 0 114 0c0 1-2 1-2 3M16 21h.01" />
              </svg>
            </div>
            <p className="mt-7 font-mono text-meta uppercase tracking-[0.16em] text-muted-foreground">
              404 · Page not found
            </p>
            <h1 className="mx-auto mt-4 max-w-xl font-heading text-[clamp(2.5rem,6vw,4rem)] leading-[1.04] tracking-[-0.02em] text-foreground">
              This page didn&apos;t make the notes.
            </h1>
            <p className="mx-auto mt-5 max-w-md text-body leading-relaxed text-muted-foreground">
              The link may be old, mistyped, or the page may have moved. You can
              start again from the Amet home page.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/"
                className="inline-flex h-11 w-full items-center justify-center rounded-full border border-primary bg-primary px-6 text-ui font-medium text-primary-foreground no-underline shadow-card transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px sm:w-auto"
              >
                Back to home
              </Link>
              <WaitlistCtaLink
                source="not-found"
                className="inline-flex h-11 w-full items-center justify-center rounded-full border border-input bg-card px-6 text-ui font-medium text-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent active:translate-y-px sm:w-auto"
              >
                Join the waitlist
              </WaitlistCtaLink>
            </div>
            <nav aria-label="Helpful destinations" className="mt-9 flex flex-wrap justify-center gap-x-6 gap-y-3 border-t border-border pt-6 text-ui">
              <Link href="/#how" className="text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground">
                See how Amet works
              </Link>
              <Link href="/#faq" className="text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground">
                Read the FAQ
              </Link>
            </nav>
          </Card>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
