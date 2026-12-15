import type { Metadata } from "next";
import Link from "next/link";

import { LandingExample } from "@/components/LandingExample";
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
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2 focus:text-ui focus:font-medium focus:shadow-raised"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main" className="flex-1">
        <section
          id="waitlist"
          className="scroll-mt-16 border-b border-border"
          aria-labelledby="hero-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 text-center sm:py-28 lg:px-10">
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-1.5 text-ui-sm font-medium text-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
              In development — join the waitlist
            </p>
            <h1
              id="hero-heading"
              className="mx-auto mt-7 max-w-3xl font-heading text-[2.5rem] leading-[1.1] tracking-[-0.01em] text-foreground md:text-display"
            >
              What was said, what was decided, what happens next.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-lead leading-relaxed text-muted-foreground">
              Amet turns your meeting recordings into structured summaries,
              action items, and answers you can verify — so every conversation
              becomes a searchable part of your team&apos;s memory.
            </p>
            <div className="mt-9 flex justify-center">
              <WaitlistForm />
            </div>

            <LandingExample />
          </div>
        </section>

        <section
          id="how"
          className="scroll-mt-16 border-b border-border"
          aria-labelledby="how-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <h2 id="how-heading" className="font-heading text-h2 text-foreground">
              Three steps, then it compounds
            </h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step) => (
                <li key={step.number}>
                  <p className="font-heading text-lead text-foreground">
                    {step.number}
                  </p>
                  <h3 className="mt-3 text-h3 font-semibold text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-ui leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="features"
          className="scroll-mt-16 border-b border-border"
          aria-labelledby="features-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <h2 id="features-heading" className="font-heading text-h2 text-foreground">
              What the first release will do
            </h2>
            <p className="mt-3 max-w-xl text-body leading-relaxed text-muted-foreground">
              Amet is being built as a web app. These are the capabilities we
              are building for the first release — described plainly, with no
              promises beyond them.
            </p>
            <ul className="mt-10 grid gap-4 md:grid-cols-2">
              {features.map((feature) => (
                <li
                  key={feature.title}
                  className="rounded-lg border border-border bg-card p-6 shadow-card"
                >
                  <h3 className="text-h3 font-semibold text-foreground">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-ui leading-relaxed text-muted-foreground">
                    {feature.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="faq"
          className="scroll-mt-16 border-b border-border"
          aria-labelledby="faq-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[1fr,1.75fr] lg:gap-16">
              <h2 id="faq-heading" className="font-heading text-h2 text-foreground">
                Questions, answered plainly
              </h2>
              <div className="divide-y divide-border rounded-lg border border-border bg-card">
                {faqs.map((faq) => (
                  <details key={faq.question} className="group px-6 py-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-ui font-medium text-foreground transition-colors duration-150 ease-out-soft hover:text-foreground [&::-webkit-details-marker]:hidden">
                      {faq.question}
                      <svg
                        className="shrink-0 text-muted-foreground transition-transform duration-200 ease-out-soft group-open:rotate-45"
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
                    <p className="mt-3 text-ui leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </p>
                    {faq.link && (
                      <Link
                        href={faq.link.href}
                        className="mt-3 inline-flex items-center gap-1.5 text-ui font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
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
          className="border-b border-border"
          aria-labelledby="cta-heading"
        >
          <div className="mx-auto max-w-app px-6 py-20 text-center lg:px-10">
            <h2
              id="cta-heading"
              className="mx-auto max-w-xl font-heading text-h2 leading-tight text-foreground"
            >
              Meetings should compound, not evaporate.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-body leading-relaxed text-muted-foreground">
              Join the waitlist and be first in when Amet opens.
            </p>
            <div className="mt-8 flex justify-center">
              <WaitlistCtaLink
                source="landing-footer"
                className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-8 text-body font-medium text-primary-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-primary/90 active:translate-y-px"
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
