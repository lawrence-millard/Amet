import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";

export const metadata: Metadata = {
  title: "Page not found",
  description: "The requested Amet page could not be found.",
};

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="flex flex-1 items-center">
        <section className="mx-auto w-full max-w-app px-6 py-20 text-center lg:px-10">
          <p className="text-ui-sm font-medium text-accent-strong">
            404 · Page not found
          </p>
          <h1 className="mx-auto mt-5 max-w-xl font-display text-[clamp(2.5rem,6vw,3.5rem)] leading-[1.075] tracking-[-0.012em] text-ink">
            This page didn&apos;t make the notes.
          </h1>
          <p className="mx-auto mt-5 max-w-md text-body leading-relaxed text-ink-2">
            The link may be old, mistyped, or the page may have moved. You can
            start again from the Amet home page.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-accent px-6 text-ui font-medium text-accent-on no-underline transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px sm:w-auto"
            >
              Back to home
            </Link>
            <WaitlistCtaLink
              source="not-found"
              className="inline-flex h-11 w-full items-center justify-center rounded-md border border-line-strong bg-surface px-6 text-ui font-medium text-ink no-underline transition-colors duration-150 ease-out-soft hover:bg-surface-2 active:translate-y-px sm:w-auto"
            >
              Join the waitlist
            </WaitlistCtaLink>
          </div>
          <nav
            aria-label="Helpful destinations"
            className="mt-10 flex flex-wrap justify-center gap-x-6 gap-y-3 text-ui"
          >
            <Link
              href="/#how"
              className="text-accent-strong underline decoration-accent/40 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-accent"
            >
              See how Amet works
            </Link>
            <Link
              href="/#faq"
              className="text-accent-strong underline decoration-accent/40 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-accent"
            >
              Read the FAQ
            </Link>
          </nav>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
