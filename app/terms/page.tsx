import type { Metadata } from "next";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Terms",
  description: "Amet terms of service — placeholder, pending legal review.",
};

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main className="flex-1">
        <div
          role="note"
          className="border-b border-[#e0c76a] bg-[#fdf6dd] px-6 py-3 text-center text-sm font-semibold text-[#6b5514]"
        >
          Placeholder, pending legal review
        </div>
        <article className="mx-auto max-w-2xl px-6 py-16">
          <h1 className="text-3xl font-bold tracking-tight text-ink">
            Terms of service
          </h1>
          <p className="mt-6 leading-relaxed text-ink-soft">
            This page is a placeholder. Amet is in development and is not yet
            available, so there are no terms of service in force yet.
          </p>
          <p className="mt-4 leading-relaxed text-ink-soft">
            Terms of service will be published here and reviewed by a
            qualified legal professional before the first release is made
            available to anyone.
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
