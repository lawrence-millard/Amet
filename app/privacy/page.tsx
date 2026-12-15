import type { Metadata } from "next";

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata: Metadata = {
  title: "Privacy",
  description: "Amet privacy policy — placeholder, pending legal review.",
};

export default function PrivacyPage() {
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
            Privacy policy
          </h1>
          <p className="mt-6 leading-relaxed text-ink-soft">
            This page is a placeholder. Amet is in development and is not yet
            available, so no privacy policy is in force yet.
          </p>
          <p className="mt-4 leading-relaxed text-ink-soft">
            A complete privacy policy — covering what data Amet collects, how
            long it is kept, who processes it, and how to have it deleted —
            will be published here and reviewed by a qualified legal
            professional before any customer data is collected.
          </p>
          <p className="mt-4 leading-relaxed text-ink-soft">
            The only data the website itself collects today is the email
            address (and optional name) you submit to the waitlist, which is
            used solely to tell you when the first release is ready and can be
            removed on request.
          </p>
        </article>
      </main>
      <SiteFooter />
    </div>
  );
}
