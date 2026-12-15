"use client";

import Link from "next/link";
import { useState } from "react";

import { EXAMPLE_MEETING } from "@/lib/example-meeting";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const STEPS = [
  { number: "01", title: "Add the conversation", description: "Upload a recording, or paste a transcript you already have." },
  { number: "02", title: "Let Amet process it", description: "Audio is transcribed first. Amet then works from the actual words, not a pre-written result." },
  { number: "03", title: "Put the outcome to work", description: "Review the summary and decisions, check off actions, and ask questions with cited answers." },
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
      <Empty className="min-h-80 rounded-2xl border border-border bg-card shadow-xs/5">
        <EmptyHeader>
          <EmptyMedia variant="icon"><MeetingIcon /></EmptyMedia>
          <EmptyTitle>No meetings yet</EmptyTitle>
          <EmptyDescription className="mt-2 leading-relaxed">
            Add a recording or paste a transcript to start your searchable meeting archive.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={<Link href="/app/upload" />} size="lg">Add your first meeting</Button>
          <Button variant="ghost" onClick={() => setGuideDismissed(false)}>Show getting-started guide</Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <Card aria-labelledby="first-run-heading" className="overflow-hidden shadow-card">
      <div className="relative overflow-hidden px-5 pb-8 pt-8 sm:px-8 sm:pb-10 sm:pt-10 lg:px-10">
        <div className="pointer-events-none absolute -right-24 -top-32 size-80 rounded-full border-[48px] border-secondary/60" aria-hidden="true" />
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setGuideDismissed(true)}
          aria-label="Dismiss getting-started guide"
          className="absolute right-3 top-3 z-1 text-muted-foreground sm:right-5 sm:top-5"
        >
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </Button>

        <div className="relative max-w-3xl">
          <p className="text-meta font-medium uppercase tracking-[0.14em] text-muted-foreground">Your first meeting</p>
          <h2 id="first-run-heading" className="mt-4 max-w-xl pr-8 font-heading text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-foreground sm:text-[2.75rem]">
            From conversation to clear next steps.
          </h2>
          <p className="mt-4 max-w-2xl text-body leading-relaxed text-muted-foreground">
            Amet turns recordings and transcripts into a useful summary, action items, and answers linked back to what was said.
          </p>
          <div className="mt-7 flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
            <Button render={<Link href="/app/upload" />} size="xl">Add your first meeting</Button>
            <Button render={<Link href={`/app/upload?example=${EXAMPLE_MEETING.slug}`} />} variant="outline" size="xl">Try an example transcript</Button>
          </div>
          <p className="mt-3 max-w-lg text-ui-sm leading-relaxed text-muted-foreground">
            The example fills the paste form with a realistic meeting. Review it, then choose when to run real processing.
          </p>
        </div>
      </div>

      <ol className="grid border-t border-border bg-secondary/35 sm:grid-cols-3">
        {STEPS.map((step) => (
          <li key={step.number} className="border-b border-border px-5 py-5 last:border-b-0 sm:border-b-0 sm:border-r sm:px-6 sm:py-6 sm:last:border-r-0 lg:px-8">
            <div className="flex items-start gap-4 sm:block">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card font-mono text-meta font-medium tabular-nums text-muted-foreground shadow-xs/5">{step.number}</span>
              <div className="sm:mt-4">
                <h3 className="text-ui font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1.5 text-ui-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </Card>
  );
}

function MeetingIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="3" y="3" width="14" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" /><path d="M6.5 7h7M6.5 10h7M6.5 13h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
