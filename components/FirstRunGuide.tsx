"use client";

import Link from "next/link";
import { useState } from "react";

import { EXAMPLE_MEETING } from "@/lib/example-meeting";

const STEPS = [
  {
    number: "01",
    title: "Add the conversation",
    description: "Upload a recording, or paste a transcript you already have.",
  },
  {
    number: "02",
    title: "Let Amet process it",
    description: "Audio is transcribed first. Amet then works from the actual words, not a pre-written result.",
  },
  {
    number: "03",
    title: "Put the outcome to work",
    description: "Review the summary and decisions, check off actions, and ask questions with cited answers.",
  },
] as const;

function storageKey(userId: string) {
  return `amet:first-run-guide-dismissed:v1:${userId}`;
}

export function FirstRunGuide({ userId }: { userId: string }) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey(userId)) === "true";
    } catch {
      return false;
    }
  });

  const setGuideDismissed = (next: boolean) => {
    setDismissed(next);
    try {
      if (next) window.localStorage.setItem(storageKey(userId), "true");
      else window.localStorage.removeItem(storageKey(userId));
    } catch {
      // The visual preference still works for this session if storage is blocked.
    }
  };

  if (dismissed) {
    return (
      <section className="rounded-xl border border-border bg-card px-6 py-12 text-center shadow-card">
        <h2 className="text-h2 font-semibold tracking-tight text-foreground">No meetings yet</h2>
        <p className="mx-auto mt-2 max-w-md text-ui leading-relaxed text-muted-foreground">
          Add a recording or paste a transcript to start your searchable meeting archive.
        </p>
        <Link
          href="/app/upload"
          className="mt-6 inline-flex h-10 items-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground no-underline transition-colors hover:bg-primary/90"
        >
          Add your first meeting
        </Link>
        <div>
          <button
            type="button"
            onClick={() => setGuideDismissed(false)}
            className="mt-5 rounded-md px-3 py-2 text-ui-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Show getting-started guide
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-labelledby="first-run-heading"
      className="relative overflow-hidden rounded-2xl border border-border bg-card shadow-card"
    >
      <div className="px-6 pb-7 pt-8 sm:px-8 sm:pb-8 sm:pt-9 lg:px-10">
        <button
          type="button"
          onClick={() => setGuideDismissed(true)}
          aria-label="Dismiss getting-started guide"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:right-5 sm:top-5"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        <p className="text-meta font-semibold uppercase tracking-[0.14em] text-foreground">
          Getting started
        </p>
        <h2
          id="first-run-heading"
          className="mt-3 max-w-xl pr-8 text-h1 font-semibold tracking-tight text-foreground"
        >
          From conversation to clear next steps.
        </h2>
        <p className="mt-3 max-w-2xl text-body leading-relaxed text-muted-foreground">
          Amet turns recordings and transcripts into a useful summary, action items,
          and answers linked back to what was said.
        </p>

        <div className="mt-6 flex flex-col items-stretch gap-3 sm:flex-row sm:items-center">
          <Link
            href="/app/upload"
            className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground no-underline transition-colors hover:bg-primary/90"
          >
            Add your first meeting
          </Link>
          <Link
            href={`/app/upload?example=${EXAMPLE_MEETING.slug}`}
            className="inline-flex h-11 items-center justify-center rounded-md border border-input bg-card px-5 text-ui font-medium text-foreground no-underline transition-colors hover:bg-accent"
          >
            Try an example transcript
          </Link>
        </div>
        <p className="mt-3 text-ui-sm leading-relaxed text-muted-foreground">
          The example fills the existing paste form with a realistic meeting. Review it,
          then choose when to run real processing.
        </p>
      </div>

      <ol className="grid border-t border-border bg-muted sm:grid-cols-3">
        {STEPS.map((step) => (
          <li
            key={step.number}
            className="border-b border-border px-6 py-5 last:border-b-0 sm:border-b-0 sm:border-r sm:px-7 sm:py-6 sm:last:border-r-0 lg:px-8"
          >
            <div className="flex items-start gap-4 sm:block">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-meta font-semibold tabular-nums text-foreground">
                {step.number}
              </span>
              <div className="sm:mt-4">
                <h3 className="text-ui font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1.5 text-ui-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
