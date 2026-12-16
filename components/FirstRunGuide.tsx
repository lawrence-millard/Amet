"use client";

import Link from "next/link";
import { useState } from "react";

import { EXAMPLE_MEETING } from "@/lib/example-meeting";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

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
      <Empty className="min-h-72 rounded-none border-y border-border bg-transparent shadow-none">
        <EmptyHeader>
          <EmptyTitle>No meetings yet</EmptyTitle>
          <EmptyDescription className="mt-2 leading-relaxed">Add a recording or paste a transcript to start your searchable meeting archive.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button render={<Link href="/app/upload" />} size="lg" className="rounded-sm">Add your first meeting</Button>
          <Button variant="ghost" onClick={() => setGuideDismissed(false)}>Show getting-started guide</Button>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <section aria-labelledby="first-run-heading" className="border-y border-border">
      <div className="relative grid gap-8 py-8 lg:grid-cols-12 lg:gap-8">
        <Button variant="ghost" size="icon" onClick={() => setGuideDismissed(true)} aria-label="Dismiss getting-started guide" className="absolute right-0 top-3 z-1 rounded-sm text-muted-foreground">
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </Button>
        <div className="lg:col-span-7">
          <p className="font-mono text-meta uppercase tracking-[0.14em] text-muted-foreground">Your first meeting</p>
          <h2 id="first-run-heading" className="mt-4 max-w-xl pr-8 font-heading text-[2.5rem] leading-[1.04] tracking-[-0.04em] text-foreground sm:text-[3rem]">From conversation to clear next steps.</h2>
          <p className="mt-4 max-w-xl text-body leading-relaxed text-muted-foreground">Amet turns recordings and transcripts into a useful summary, action items, and answers linked back to what was said.</p>
        </div>
        <div className="lg:col-span-4 lg:col-start-9 lg:border-l lg:border-border lg:pl-6">
          <div className="flex flex-col items-stretch gap-3">
            <Button render={<Link href="/app/upload" />} size="xl" className="rounded-sm">Add your first meeting</Button>
            <Button render={<Link href={`/app/upload?example=${EXAMPLE_MEETING.slug}`} />} variant="outline" size="xl" className="rounded-sm">Try an example transcript</Button>
          </div>
          <p className="mt-4 max-w-md text-ui-sm leading-relaxed text-muted-foreground">The example fills the paste form with a realistic meeting. Review it, then choose when to run real processing.</p>
        </div>
      </div>
      <ol className="border-t border-foreground">
        {STEPS.map((step) => (
          <li key={step.number} className="grid gap-2 border-b border-border py-5 last:border-b-0 sm:grid-cols-[3rem_1fr_1.5fr] sm:gap-5">
            <span className="font-mono text-meta text-muted-foreground">{step.number}</span>
            <h3 className="text-ui font-semibold text-foreground">{step.title}</h3>
            <p className="max-w-md text-ui-sm leading-relaxed text-muted-foreground">{step.description}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
