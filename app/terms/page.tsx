import type { Metadata } from "next";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { baseOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "Amet terms of service — placeholder, pending legal review.",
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
          className="border-b border-warn/30 bg-warn-soft px-6 py-3 text-center text-ui-sm font-semibold text-warn"
        >
          Placeholder, pending legal review
        </div>
        <article className="mx-auto max-w-2xl px-6 py-16">
          <h1 className="text-h1 font-semibold tracking-tight text-ink">
            Terms of service
          </h1>
          <p className="mt-6 text-body leading-relaxed text-ink-2">
            This page is a placeholder. Amet is in development and is not yet
            available, so there are no terms of service in force yet.
          </p>
          <p className="mt-4 text-body leading-relaxed text-ink-2">
            Terms of service will be published here and reviewed by a qualified
            legal professional before the first release is made available to
            anyone.
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
