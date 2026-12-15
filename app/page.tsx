import type { Metadata } from "next";
import Link from "next/link";

import { LandingExample } from "@/components/LandingExample";
import { WaitlistForm } from "@/components/WaitlistForm";
import { WaitlistCtaLink } from "@/components/WaitlistCtaLink";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-mono text-meta uppercase tracking-[0.16em] text-muted-foreground">
      {children}
    </p>
  );
}

function FeatureIcon({ index }: { index: number }) {
  const paths = [
    <path key="upload" d="M12 16V4m0 0L7 9m5-5l5 5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3" />,
    <path key="summary" d="M5 5h14M5 10h14M5 15h8M17 14l2 2 4-5" />,
    <path key="ask" d="M8 15l-4 4v-5a8 8 0 1116-4a8 8 0 01-12 5M9 8h6M9 11h4" />,
    <path key="search" d="M10.5 18a7.5 7.5 0 100-15a7.5 7.5 0 000 15M16 16l5 5" />,
  ];

  return (
    <span className="flex size-10 items-center justify-center rounded-xl border border-border bg-muted text-foreground">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {paths[index]}
      </svg>
    </span>
  );
}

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
          className="relative scroll-mt-20 overflow-hidden border-b border-border"
          aria-labelledby="hero-heading"
        >
          <div
            className="pointer-events-none absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom,black,transparent_88%)]"
            style={{
              backgroundImage:
                "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
            aria-hidden="true"
          />
          <div className="relative mx-auto grid max-w-app items-center gap-12 px-5 py-14 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-14 lg:px-10 lg:py-24">
            <div className="max-w-xl">
              <Badge variant="outline" size="lg" className="gap-2 px-3 font-sans text-ui-sm">
                <span className="size-1.5 animate-pulse-soft rounded-full bg-success" aria-hidden="true" />
                In development — join the waitlist
              </Badge>
              <h1
                id="hero-heading"
                className="mt-6 font-heading text-[clamp(2.75rem,6vw,3.75rem)] leading-[1.01] tracking-[-0.025em] text-foreground"
              >
                What was said, what was decided, what happens next.
              </h1>
              <p className="mt-6 max-w-lg text-lead leading-relaxed text-muted-foreground">
                Amet turns your meeting recordings into structured summaries,
                action items, and answers you can verify — so every conversation
                becomes a searchable part of your team&apos;s memory.
              </p>
              <div className="mt-8 rounded-2xl border border-border bg-card p-5 text-left shadow-raised sm:p-6">
                <WaitlistForm />
              </div>
            </div>
            <LandingExample />
          </div>
        </section>

        <section
          id="how"
          className="scroll-mt-20 border-b border-border bg-muted/60"
          aria-labelledby="how-heading"
        >
          <div className="mx-auto max-w-app px-5 py-16 sm:px-6 sm:py-20 lg:px-10">
            <SectionLabel>How it works</SectionLabel>
            <div className="mt-3 flex flex-col justify-between gap-4 md:flex-row md:items-end">
              <h2 id="how-heading" className="font-heading text-[clamp(2rem,4vw,2.75rem)] leading-tight text-foreground">
                Three steps, then it compounds
              </h2>
              <p className="font-mono text-meta text-muted-foreground md:pb-1">RECORD → UNDERSTAND → ACT</p>
            </div>
            <ol className="mt-10 grid overflow-hidden rounded-2xl border border-border bg-card shadow-card md:grid-cols-3 md:divide-x md:divide-border">
              {steps.map((step) => (
                <li key={step.number} className="relative p-6 not-last:border-b not-last:border-border sm:p-8 md:not-last:border-b-0">
                  <div className="flex items-center gap-3">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary font-mono text-meta text-primary-foreground">
                      {step.number}
                    </span>
                    <span className="h-px flex-1 bg-border" aria-hidden="true" />
                  </div>
                  <h3 className="mt-7 font-heading text-h2 text-foreground">
                    {step.title}
                  </h3>
                  <p className="mt-3 text-ui leading-relaxed text-muted-foreground">
                    {step.body}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="features"
          className="scroll-mt-20 border-b border-border"
          aria-labelledby="features-heading"
        >
          <div className="mx-auto max-w-app px-5 py-16 sm:px-6 sm:py-20 lg:px-10">
            <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
              <div>
                <SectionLabel>The first release</SectionLabel>
                <h2 id="features-heading" className="mt-3 font-heading text-[clamp(2rem,4vw,2.75rem)] leading-tight text-foreground">
                  What the first release will do
                </h2>
              </div>
              <p className="max-w-xl text-body leading-relaxed text-muted-foreground lg:justify-self-end">
                Amet is being built as a web app. These are the capabilities we
                are building for the first release — described plainly, with no
                promises beyond them.
              </p>
            </div>
            <ul className="mt-10 grid gap-4 md:grid-cols-2">
              {features.map((feature, index) => (
                <li key={feature.title}>
                  <Card className="h-full p-6 transition-[border-color,box-shadow] duration-200 ease-out-soft hover:border-input hover:shadow-raised sm:p-7">
                    <div className="flex items-start justify-between gap-4">
                      <FeatureIcon index={index} />
                      <span className="font-mono text-meta text-muted-foreground">0{index + 1}</span>
                    </div>
                    <h3 className="mt-6 font-heading text-h2 text-foreground">
                      {feature.title}
                    </h3>
                    <p className="mt-3 max-w-lg text-ui leading-relaxed text-muted-foreground">
                      {feature.body}
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="faq"
          className="scroll-mt-20 border-b border-border bg-muted/60"
          aria-labelledby="faq-heading"
        >
          <div className="mx-auto max-w-app px-5 py-16 sm:px-6 sm:py-20 lg:px-10">
            <div className="grid gap-10 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16">
              <div>
                <SectionLabel>FAQ</SectionLabel>
                <h2 id="faq-heading" className="mt-3 max-w-sm font-heading text-[clamp(2rem,4vw,2.75rem)] leading-tight text-foreground">
                  Questions, answered plainly
                </h2>
              </div>
              <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-card">
                {faqs.map((faq) => (
                  <details key={faq.question} className="group px-5 py-5 sm:px-6">
                    <summary className="flex min-h-7 cursor-pointer list-none items-center justify-between gap-4 rounded-md text-body font-medium text-foreground transition-colors duration-150 ease-out-soft [&::-webkit-details-marker]:hidden">
                      {faq.question}
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-transform duration-200 ease-out-soft group-open:rotate-45">
                        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                          <path d="M7 1v12M1 7h12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      </span>
                    </summary>
                    <p className="mt-4 max-w-2xl text-ui leading-relaxed text-muted-foreground">
                      {faq.answer}
                    </p>
                    {faq.link && (
                      <Link
                        href={faq.link.href}
                        className="mt-4 inline-flex items-center gap-1.5 text-ui font-medium text-foreground underline decoration-foreground/30 underline-offset-4 transition-colors duration-150 ease-out-soft hover:decoration-foreground"
                      >
                        {faq.link.label}
                        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                          <path d="M2.5 9.5L9.5 2.5M9.5 2.5H4M9.5 2.5V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </Link>
                    )}
                  </details>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="bg-foreground text-background" aria-labelledby="cta-heading">
          <div className="mx-auto max-w-app px-5 py-16 text-center sm:px-6 sm:py-20 lg:px-10">
            <p className="font-mono text-meta uppercase tracking-[0.16em] text-background/60">Amet · In development</p>
            <h2 id="cta-heading" className="mx-auto mt-4 max-w-2xl font-heading text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.05] text-background">
              Meetings should compound, not evaporate.
            </h2>
            <p className="mx-auto mt-4 max-w-md text-body leading-relaxed text-background/65">
              Join the waitlist and be first in when Amet opens.
            </p>
            <div className="mt-8 flex justify-center">
              <WaitlistCtaLink
                source="landing-footer"
                className="inline-flex h-11 items-center justify-center rounded-full bg-background px-7 text-ui font-medium text-foreground no-underline shadow-raised transition-transform duration-150 ease-out-soft hover:-translate-y-0.5 active:translate-y-0"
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
