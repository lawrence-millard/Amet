"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardPanel, CardTitle } from "@/components/ui/card";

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
      // The card still stays dismissed for this session if storage is blocked.
    }
  };

  return (
    <Card className="mb-6 overflow-hidden bg-secondary/45 shadow-none">
      <CardHeader className="border-b border-border/70 pb-5 pr-14">
        <p className="text-meta font-medium uppercase tracking-[0.12em] text-muted-foreground">
          Ready to explore
        </p>
        <CardTitle id={`next-steps-${meetingId}`} className="mt-1 text-xl">
          What would you like to do next?
        </CardTitle>
        <CardDescription>Start with the outcome, then follow the evidence back to the conversation.</CardDescription>
      </CardHeader>
      <Button
        variant="ghost"
        size="icon-sm"
        onClick={dismiss}
        aria-label="Dismiss meeting next steps"
        className="absolute right-4 top-4 z-1 text-muted-foreground"
      >
        <svg viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </Button>
      <CardPanel className="grid gap-2 p-4 sm:grid-cols-3">
        <NextStepButton label="Ask a question" description="Get a cited answer." onClick={onAsk} icon="ask" />
        <NextStepButton label="Search meetings" description="Find any passage." onClick={onSearch} icon="search" />
        <NextStepButton label="Track actions" description="Edit owners and tasks." onClick={onActions} icon="actions" />
      </CardPanel>
    </Card>
  );
}

function NextStepButton({
  label,
  description,
  onClick,
  icon,
}: {
  label: string;
  description: string;
  onClick: () => void;
  icon: "ask" | "search" | "actions";
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex min-h-20 items-center gap-3 rounded-xl border border-border/70 bg-card px-4 py-3 text-left shadow-xs/5 outline-none transition-all hover:-translate-y-0.5 hover:border-ring/50 hover:shadow-card focus-visible:ring-2 focus-visible:ring-ring sm:block"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-foreground transition-colors group-hover:bg-accent">
        <NextStepIcon icon={icon} />
      </span>
      <span className="block sm:mt-3">
        <span className="block text-ui-sm font-semibold text-foreground">{label}</span>
        <span className="mt-0.5 block text-meta leading-relaxed text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

function NextStepIcon({ icon }: { icon: "ask" | "search" | "actions" }) {
  if (icon === "search") {
    return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM13.5 13.5l-3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
  }
  if (icon === "actions") {
    return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4"><path d="M3 4.5l1.5 1.5L7 2.5M3 11.5l1.5 1.5L7 9.5M9 4.5h4M9 11.5h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  }
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className="size-4"><path d="M2.5 3a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7l-4.5 3V3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /><path d="M5.5 5h5M5.5 8h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
