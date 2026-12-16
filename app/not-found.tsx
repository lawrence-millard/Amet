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
        <section className="mx-auto grid w-full max-w-app gap-10 px-5 py-16 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:px-10">
          <div className="lg:col-span-5">
            <p className="font-heading text-[clamp(7rem,18vw,13rem)] leading-[0.8] tracking-[-0.07em] text-muted-foreground/25" aria-hidden="true">404</p>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 lg:border-l lg:border-border lg:pl-8">
            <p className="font-mono text-meta uppercase tracking-[0.16em] text-muted-foreground">404 · Page not found</p>
            <h1 className="mt-5 max-w-xl font-heading text-[clamp(2.75rem,6vw,4.5rem)] leading-[1.01] tracking-[-0.04em] text-foreground">
              This page didn&apos;t make the notes.
            </h1>
            <p className="mt-5 max-w-md text-body leading-relaxed text-muted-foreground">
              The link may be old, mistyped, or the page may have moved. You can
              start again from the Amet home page.
            </p>
            <div className="mt-8 flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <Link href="/" className="inline-flex h-11 items-center justify-center rounded-sm bg-primary px-6 text-ui font-medium text-primary-foreground no-underline hover:bg-primary/90">
                Back to home
              </Link>
              <WaitlistCtaLink source="not-found" className="inline-flex items-center border-b border-foreground pb-1 text-ui font-medium text-foreground no-underline hover:text-muted-foreground">
                Join the waitlist
              </WaitlistCtaLink>
            </div>
            <nav aria-label="Helpful destinations" className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-border pt-6 text-ui">
              <Link href="/#how" className="text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">See how Amet works</Link>
              <Link href="/#faq" className="text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">Read the FAQ</Link>
            </nav>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
