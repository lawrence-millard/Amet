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
          <p className="text-ui-sm font-medium text-foreground">
            404 · Page not found
          </p>
          <h1 className="mx-auto mt-5 max-w-xl font-heading text-[clamp(2.5rem,6vw,3.5rem)] leading-[1.075] tracking-[-0.012em] text-foreground">
            This page didn&apos;t make the notes.
          </h1>
          <p className="mx-auto mt-5 max-w-md text-body leading-relaxed text-muted-foreground">
            The link may be old, mistyped, or the page may have moved. You can
            start again from the Amet home page.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/"
              className="inline-flex h-11 w-full items-center justify-center rounded-md bg-primary px-6 text-ui font-medium text-primary-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px sm:w-auto"
            >
              Back to home
            </Link>
            <WaitlistCtaLink
              source="not-found"
              className="inline-flex h-11 w-full items-center justify-center rounded-md border border-input bg-card px-6 text-ui font-medium text-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-accent active:translate-y-px sm:w-auto"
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
              className="text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
            >
              See how Amet works
            </Link>
            <Link
              href="/#faq"
              className="text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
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
