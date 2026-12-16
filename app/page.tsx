import type { Metadata } from "next";
import Link from "next/link";

import { LandingExample } from "@/components/LandingExample";
import { MeetingDither } from "@/components/MeetingDither";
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
        <section className="relative isolate overflow-hidden border-b border-border" aria-labelledby="hero-heading">
          <MeetingDither className="absolute inset-0 -z-10" />
          <div className="mx-auto max-w-app px-5 pb-16 pt-8 sm:px-6 sm:pb-20 sm:pt-10 lg:px-10">
            <div className="flex items-center justify-between gap-4 border-b border-border pb-4 font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">
              <p>Amet / Meeting memory</p>
              <p>In development</p>
            </div>
            <div className="mx-auto mt-12 max-w-5xl text-center sm:mt-16">
              <h1 id="hero-heading" className="font-heading text-[clamp(3rem,8vw,6.5rem)] leading-[0.94] tracking-[-0.05em] text-foreground">
                <span className="block">What was said,</span>{" "}
                <span className="block">what was decided,</span>{" "}
                <span className="block">what happens next.</span>
              </h1>
              <p className="mx-auto mt-7 max-w-xl text-lead leading-relaxed text-muted-foreground">
                Amet turns your meeting recordings into structured summaries,
                action items, and answers with citations — so the decisions from
                your real meetings stay useful.
              </p>
              <WaitlistCtaLink source="landing-hero" className="mt-8 inline-flex min-h-11 items-center rounded-full bg-primary px-6 py-3 text-ui font-medium text-primary-foreground no-underline transition-colors hover:bg-primary/85">
                Join the waitlist
              </WaitlistCtaLink>
            </div>
            <div className="mx-auto mt-14 max-w-3xl border border-border bg-background/95 px-5 py-6 text-left shadow-raised backdrop-blur-sm sm:mt-20 sm:px-7">
              <LandingExample />
            </div>
          </div>
        </section>

        <section id="waitlist" className="scroll-mt-20 border-b border-border" aria-labelledby="waitlist-heading">
          <div className="mx-auto grid max-w-app gap-10 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-8 lg:px-10">
            <div className="lg:col-span-5">
              <p className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">First release / Waitlist</p>
              <h2 id="waitlist-heading" className="mt-4 max-w-md font-heading text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.04] tracking-[-0.035em] text-foreground">
                Be first in when Amet opens.
              </h2>
            </div>
            <div className="max-w-md lg:col-span-6 lg:col-start-7">
              <WaitlistForm />
            </div>
          </div>
        </section>

        <section id="how" className="scroll-mt-20 border-b border-border" aria-labelledby="how-heading">
          <div className="mx-auto grid max-w-app gap-10 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-8 lg:px-10">
            <div className="lg:col-span-4">
              <p className="font-mono text-meta text-muted-foreground">01—03 / THE WORKING LOOP</p>
              <h2 id="how-heading" className="mt-4 max-w-sm font-heading text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.04] tracking-[-0.035em] text-foreground">
                Three steps, then it compounds
              </h2>
            </div>
            <ol className="border-t border-foreground lg:col-span-8">
              {steps.map((step) => (
                <li key={step.number} className="grid gap-3 border-b border-border py-7 sm:grid-cols-[3rem_1fr] lg:grid-cols-[3rem_1fr_1.35fr] lg:gap-5 lg:py-8">
                  <span className="font-mono text-meta text-muted-foreground">{step.number}</span>
                  <h3 className="font-heading text-h2 leading-tight text-foreground">{step.title}</h3>
                  <p className="max-w-md text-ui leading-relaxed text-muted-foreground sm:col-start-2 lg:col-start-3">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="faq" className="scroll-mt-20 border-b border-border" aria-labelledby="faq-heading">
          <div className="mx-auto grid max-w-app gap-12 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-8 lg:px-10">
            <div className="lg:col-span-4">
              <div className="lg:sticky lg:top-28">
                <p className="font-mono text-meta text-muted-foreground">NOTES / FAQ</p>
                <h2 id="faq-heading" className="mt-4 max-w-sm font-heading text-[clamp(2.5rem,5vw,3.75rem)] leading-[1.04] tracking-[-0.035em] text-foreground">
                  Questions, answered plainly
                </h2>
              </div>
            </div>
            <div className="border-t border-foreground lg:col-span-8">
              {faqs.map((faq) => (
                <details key={faq.question} className="group border-b border-border py-6">
                  <summary className="flex cursor-pointer list-none items-baseline justify-between gap-5 rounded-sm text-lead font-medium text-foreground [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <span className="shrink-0 font-mono text-h3 font-normal text-muted-foreground transition-transform duration-200 group-open:rotate-45">+</span>
                  </summary>
                  <p className="mt-5 max-w-2xl text-ui leading-relaxed text-muted-foreground">{faq.answer}</p>
                  {faq.link && (
                    <Link href={faq.link.href} className="mt-4 inline-flex items-center gap-1.5 text-ui font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-foreground">
                      {faq.link.label}
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.5 9.5L9.5 2.5M9.5 2.5H4M9.5 2.5V8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </Link>
                  )}
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className="bg-[#181818] text-[#f5f5f5]" aria-labelledby="cta-heading">
          <div className="mx-auto grid max-w-app gap-10 px-5 py-16 sm:px-6 sm:py-20 lg:grid-cols-12 lg:gap-8 lg:px-10">
            <h2 id="cta-heading" className="font-heading text-[clamp(3rem,6vw,4.5rem)] leading-[1.01] tracking-[-0.04em] lg:col-span-8">
              <span className="block">Meetings should compound,</span>{" "}
              <span className="block sm:pl-[7%]">not evaporate.</span>
            </h2>
            <div className="flex flex-col items-start justify-end lg:col-span-3 lg:col-start-10">
              <p className="max-w-xs text-body leading-relaxed text-[#f5f5f5]/65">Join the waitlist and be first in when Amet opens.</p>
              <WaitlistCtaLink source="landing-footer" className="mt-6 inline-flex items-center gap-3 border-b border-[#f5f5f5] pb-2 text-lead font-medium text-[#f5f5f5] no-underline transition-colors hover:text-[#f5f5f5]/65">
                Join the waitlist
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 13L13 3M13 3H5M13 3V11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </WaitlistCtaLink>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
