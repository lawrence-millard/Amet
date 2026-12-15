import type { Metadata } from "next";
import Link from "next/link";

import { WaitlistForm } from "@/components/WaitlistForm";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { baseOpenGraph } from "@/lib/site";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: { ...baseOpenGraph, url: "/" },
};

const steps = [
  {
    number: "01",
    title: "Bring the recording",
    body: "Upload a meeting you already recorded, or paste a transcript you already have. Amet never joins your calls — you decide exactly what to share.",
  },
  {
    number: "02",
    title: "Read the meeting",
    body: "Minutes later you have a structured summary: key points, decisions, and action items with suggested owners — each traceable to the moment it was said.",
  },
  {
    number: "03",
    title: "Ask, search, act",
    body: "Search a word across every meeting, ask a question and get an answer with citations to the exact passages, and check actions off as they land.",
  },
];

const features = [
  {
    title: "Bring your own meetings",
    body: "Upload a meeting recording, or paste a transcript you already have. Amet never joins your calls or records anything on its own — you decide exactly what to share.",
  },
  {
    title: "Summaries that end in actions",
    body: "Every meeting becomes a structured summary: the key points, the decisions made, and the action items with suggested owners — each traceable back to the moment it was said.",
  },
  {
    title: "Ask questions, get receipts",
    body: "Ask what was said about a topic and get an answer grounded in the transcript, with citations that link to the exact passages supporting it. No invented answers.",
  },
  {
    title: "Find any conversation again",
    body: "Search a word or phrase across everything you have added and jump straight to the matching moment. Your meetings stop disappearing into old notebooks and exports.",
  },
];

const exampleDecisions = [
  { text: "Free tier stays.", time: "12:03" },
  { text: "Seat limits move to Pro, with a 14-day grace period.", time: "18:26" },
  { text: "Pricing page ships with the launch, not before.", time: "31:54" },
];

const faqs = [
  {
    question: "What does Amet record?",
    answer:
      "Nothing by itself. Amet does not join your calls, capture your screen, or record automatically. You bring a recording you already made — with the consent of everyone in it — or paste an existing transcript. What happens to your meetings is always your choice.",
  },
  {
    question: "How does transcription work?",
    answer:
      "In the first release, when you upload audio it is transcribed by a specialist speech-to-text provider that is not permitted to train its models on your data. The recording itself is deleted shortly after transcription — Amet keeps the text, not the audio. If you paste a transcript, no audio is involved at all.",
  },
  {
    question: "What happens to my data?",
    answer:
      "Your transcripts, summaries, and action items stay in your account until you delete them. Deleting a meeting removes its data, and deleting your account removes everything. The full retention policy will be published with the first release, before any real recordings are collected.",
    link: { href: "/privacy", label: "Read what we store, how long we keep it, and how deletion works" },
  },
  {
    question: "How much will it cost?",
    answer:
      "Pricing is not decided yet. The first release will launch with a clear, simple pricing page, and people on the waitlist will hear the details first.",
  },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:text-ui focus:font-medium focus:shadow-raised"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        <section
          id="waitlist"
          className="scroll-mt-16 border-b border-line"
          aria-labelledby="hero-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 text-center sm:py-28 lg:px-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-accent/20 bg-surface px-3.5 py-1.5 text-ui-sm font-medium text-accent-strong">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              In development — join the waitlist
            </p>
            <h1
              id="hero-heading"
              className="mx-auto mt-7 max-w-3xl font-display text-[2.5rem] leading-[1.1] tracking-[-0.01em] text-ink md:text-display"
            >
              What was said, what was decided, what happens next.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lead leading-relaxed text-ink-2">
              Amet turns your meeting recordings into structured summaries,
              action items, and answers you can verify — so every conversation
              becomes a searchable part of your team&apos;s memory.
            </p>
            <div className="mt-9 flex justify-center">
              <WaitlistForm />
            </div>

            <div className="mx-auto mt-14 max-w-3xl text-left" aria-hidden="true">
              <p className="mb-3 flex items-center gap-1.5 text-meta font-medium text-ink-3">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 12 12"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0 text-accent"
                >
                  <rect x="1.5" y="2" width="9" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.25" />
                  <path d="M4 7.5h4M4 4.5h2.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
                </svg>
                Example — a summary Amet produces from a recording you upload
              </p>
              <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-raised">
                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                  <div>
                    <p className="text-ui font-medium text-ink">
                      Pricing review — product &amp; growth sync
                    </p>
                    <p className="mt-0.5 text-meta text-ink-3">
                      14 Dec 2026 · 47 min · Audio recording
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-positive/25 bg-positive-soft px-2.5 py-1 text-meta font-medium text-positive">
                    <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
                    Ready
                  </span>
                </div>
                <div className="grid gap-6 px-6 py-6 sm:grid-cols-2">
                  <div>
                    <h3 className="text-ui font-semibold text-ink">In brief</h3>
                    <p className="mt-2 text-ui leading-relaxed text-ink-2">
                      The team agreed to keep the starter tier free, move seat
                      limits to the Pro plan, and hold the March launch date.
                    </p>
                    <h3 className="mt-5 text-ui font-semibold text-ink">
                      Decisions made
                    </h3>
                    <ul className="mt-2.5 space-y-2">
                      {exampleDecisions.map((decision) => (
                        <li
                          key={decision.time}
                          className="flex items-start gap-2.5 text-ui leading-relaxed text-ink-2"
                        >
                          <svg
                            className="mt-1 shrink-0 text-accent"
                            width="12"
                            height="12"
                            viewBox="0 0 12 12"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M2.5 6l2.5 2.5L9.5 3.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                          <span>
                            {decision.text}{" "}
                            <span className="whitespace-nowrap text-meta text-ink-3">
                              — from {decision.time}
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded-lg bg-surface-2 p-4">
                    <h3 className="text-ui font-semibold text-ink">
                      Action items
                    </h3>
                    <ul className="mt-3 space-y-3">
                      <li className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-accent bg-accent">
                          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                            <path
                              d="M2.5 6l2.5 2.5L9.5 3.5"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              className="text-accent-on"
                            />
                          </svg>
                        </span>
                        <p className="text-ui text-ink-3 line-through">
                          Draft the new seat-limit copy — Daniel
                        </p>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-line-strong bg-surface" />
                        <p className="text-ui text-ink">
                          Send the revised pricing table for sign-off{" "}
                          <span className="text-ink-3">— Priya</span>
                        </p>
                      </li>
                      <li className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border border-line-strong bg-surface" />
                        <p className="text-ui text-ink">
                          Book the launch readiness review{" "}
                          <span className="text-ink-3">— Maya</span>
                        </p>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section
          id="how"
          className="scroll-mt-16 border-b border-line"
          aria-labelledby="how-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <h2 id="how-heading" className="font-display text-h2 text-ink">
              Three steps, then it compounds
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step) => (
                <li key={step.number}>
                  <p className="font-display text-lead text-accent">
                    {step.number}
                  </p>
                  <h3 className="mt-3 text-h3 font-semibold text-ink">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-ui leading-relaxed text-ink-2">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="features"
          className="scroll-mt-16 border-b border-line"
          aria-labelledby="features-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <h2 id="features-heading" className="font-display text-h2 text-ink">
              What the first release will do
            </h2>
            <p className="mt-3 max-w-xl text-body leading-relaxed text-ink-2">
              Amet is being built as a web app. These are the capabilities we
              are building for the first release — described plainly, with no
              promises beyond them.
            </p>
            <ul className="mt-10 grid gap-4 md:grid-cols-2">
              {features.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-lg border border-line bg-surface p-6 shadow-card"
                >
                  <h3 className="text-h3 font-semibold text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-ui leading-relaxed text-ink-2">
                    {feature.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="faq"
          className="scroll-mt-16 border-b border-line"
          aria-labelledby="faq-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[1fr,1.75fr] lg:gap-16">
              <h2 id="faq-heading" className="font-display text-h2 text-ink">
                Questions, answered plainly
              </h2>
              <div className="divide-y divide-line rounded-lg border border-line bg-surface">
                {faqs.map((faq) => (
                  <details key={faq.question} className="group px-6 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-ui font-medium text-ink transition-colors duration-150 ease-out-soft hover:text-accent-strong [&::-webkit-details-marker]:hidden">
                      {faq.question}
                      <svg
                        className="shrink-0 text-ink-3 transition-transform duration-200 ease-out-soft group-open:rotate-45"
                        width="14"
                        height="14"
                        viewBox="0 0 14 14"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M7 1v12M1 7h12"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      </svg>
                    </summary>
                    <p className="mt-3 text-ui leading-relaxed text-ink-2">
                      {faq.answer}
                    </p>
                    {faq.link && (
                      <Link
                        href={faq.link.href}
                        className="mt-3 inline-flex items-center gap-1.5 text-ui font-medium text-accent-strong underline decoration-accent/40 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-accent"
                      >
                        {faq.link.label}
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                          <path
                            d="M2.5 9.5L9.5 2.5M9.5 2.5H4M9.5 2.5V8"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      </Link>
                    )}
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          className="border-b border-line"
          aria-labelledby="cta-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 text-center lg:px-10">
            <h2
              id="cta-heading"
              className="mx-auto max-w-xl font-display text-h2 leading-tight text-ink"
            >
              Meetings should compound, not evaporate.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-body leading-relaxed text-ink-2">
              Join the waitlist and be first in when Amet opens.
            </p>
            <div className="mt-8 flex justify-center">
              <WaitlistCtaLink
                source="landing-footer"
                className="inline-flex h-11 items-center justify-center rounded-md bg-accent px-8 text-body font-medium text-accent-on no-underline transition-colors duration-150 ease-out-soft hover:bg-accent-strong active:translate-y-px"
              >
                Join the waitlist
              </WaitlistCtaLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
