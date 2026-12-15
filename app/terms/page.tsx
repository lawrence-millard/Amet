import type { Metadata } from "next";
import Link from "next/link";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { baseOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms during development",
  description: "Amet’s terms status while the product is in development.",
  alternates: { canonical: "/terms" },
  openGraph: { ...baseOpenGraph, url: "/terms" },
};

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div
          role="note"
          className="border-b border-warning/32 bg-warning/10 px-6 py-3 text-center text-ui-sm font-semibold text-warning-foreground"
        >
          In development — terms are not yet in force
        </div>
        <article className="mx-auto max-w-2xl px-6 py-16">
          <h1 className="text-h1 font-semibold tracking-tight text-foreground">
            Terms of service
          </h1>
          <p className="mt-6 text-body leading-relaxed text-muted-foreground">
            Amet is in development and is not yet generally available. There
            are no terms of service in force today.
          </p>

          <section className="mt-10">
            <h2 className="text-h3 font-semibold text-foreground">
              Before the first release
            </h2>
            <p className="mt-3 text-body leading-relaxed text-muted-foreground">
              Complete terms will be published on this page and reviewed by a
              qualified legal professional before the first release is made
              available to anyone.
            </p>
          </section>

          <section className="mt-10">
            <h2 className="text-h3 font-semibold text-foreground">
              What joining the waitlist means
            </h2>
            <p className="mt-3 text-body leading-relaxed text-muted-foreground">
              Joining the waitlist only asks us to email you when the first
              release is ready. It does not create an Amet account, start a
              subscription, or take a payment.
            </p>
            <p className="mt-4 text-body leading-relaxed text-muted-foreground">
              The waitlist collects your email address and, if you choose to
              provide it, your name. You can ask for those details to be
              removed at any time.
            </p>
            <Link
              href="/privacy"
              className="mt-4 inline-flex text-ui font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
            >
              Read how waitlist data is handled
            </Link>
          </section>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
