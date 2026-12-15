import type { Metadata } from "next";
import Link from "next/link";

import { LegalShell } from "@/components/LegalShell";
import { baseOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms during development",
  description: "Amet’s terms status while the product is in development.",
  alternates: { canonical: "/terms" },
  openGraph: { ...baseOpenGraph, url: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalShell
      title="Terms of service"
      notice="In development — terms are not yet in force"
      description={
        <>
          Amet is in development and is not yet generally available. There
          are no terms of service in force today.
        </>
      }
      sections={[
        { id: "before-the-first-release", title: "Before the first release" },
        { id: "what-joining-the-waitlist-means", title: "What joining the waitlist means" },
      ]}
    >
      <section id="before-the-first-release" className="scroll-mt-28 border-b border-border pb-8">
        <h2 className="font-heading text-h2 text-foreground">
          Before the first release
        </h2>
        <p className="mt-4 text-body leading-relaxed text-muted-foreground">
          Complete terms will be published on this page and reviewed by a
          qualified legal professional before the first release is made
          available to anyone.
        </p>
      </section>

      <section id="what-joining-the-waitlist-means" className="scroll-mt-28 pt-8">
        <h2 className="font-heading text-h2 text-foreground">
          What joining the waitlist means
        </h2>
        <p className="mt-4 text-body leading-relaxed text-muted-foreground">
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
          className="mt-5 inline-flex text-ui font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
        >
          Read how waitlist data is handled
        </Link>
      </section>
    </LegalShell>
  );
}
