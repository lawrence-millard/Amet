"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

function storageKey(meetingId: string) {
  return `amet:meeting-next-steps-dismissed:v1:${meetingId}`;
}

export function MeetingNextSteps({
  meetingId,
  onAsk,
  onSearch,
  onActions,
}: {
  meetingId: string;
  onAsk: () => void;
  onSearch: () => void;
  onActions: () => void;
}) {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(storageKey(meetingId)) === "true";
    } catch {
      return false;
    }
  });

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(storageKey(meetingId), "true");
    } catch {
      // The dismissal still applies for this session if storage is blocked.
    }
  };

  return (
    <section aria-labelledby={`next-steps-${meetingId}`} className="relative mb-7 border-b border-border pb-6">
      <Button variant="ghost" size="icon-sm" onClick={dismiss} aria-label="Dismiss meeting next steps" className="absolute right-0 top-0 z-1 rounded-sm text-muted-foreground">
        <svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </Button>
      <p className="font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Ready to explore</p>
      <h2 id={`next-steps-${meetingId}`} className="mt-2 pr-8 font-heading text-h2 tracking-[-0.025em] text-foreground">What would you like to do next?</h2>
      <p className="mt-2 text-ui-sm text-muted-foreground">Start with the outcome, then follow the evidence back to the conversation.</p>
      <div className="mt-5 grid border-t border-foreground sm:grid-cols-3">
        <NextStepButton label="Ask a question" description="Get a cited answer." onClick={onAsk} />
        <NextStepButton label="Search meetings" description="Find any passage." onClick={onSearch} />
        <NextStepButton label="Track actions" description="Edit owners and tasks." onClick={onActions} />
      </div>
    </section>
  );
}

function NextStepButton({ label, description, onClick }: { label: string; description: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="group border-b border-border py-4 pr-4 text-left outline-none transition-colors hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:not-last:border-r sm:not-last:pr-4 sm:not-last:pl-4 sm:first:pl-0">
      <span className="block text-ui font-medium">{label}</span>
      <span className="mt-1 block text-meta text-muted-foreground">{description} <span aria-hidden="true">↗</span></span>
    </button>
  );
}
