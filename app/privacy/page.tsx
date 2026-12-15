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
          className="border-b border-warn/30 bg-warn-soft px-6 py-3 text-center text-ui-sm font-semibold text-warn"
        >
          Placeholder, pending legal review
        </div>
        <article className="mx-auto max-w-2xl px-6 py-16">
          <h1 className="text-h1 font-semibold tracking-tight text-ink">
            Privacy policy
          </h1>
          <p className="mt-6 text-body leading-relaxed text-ink-2">
            This page is a placeholder. Amet is in development and is not yet
            available, so no privacy policy is in force yet.
          </p>
          <p className="mt-4 text-body leading-relaxed text-ink-2">
            A complete privacy policy — covering what data Amet collects, how
            long it is kept, who processes it, and how to have it deleted —
            will be published here and reviewed by a qualified legal
            professional before any customer data is collected.
          </p>
          <p className="mt-4 text-body leading-relaxed text-ink-2">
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
