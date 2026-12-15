"use client";

import { useState } from "react";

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
    <section
      aria-labelledby={`next-steps-${meetingId}`}
      className="relative mb-7 rounded-xl border border-border bg-accent p-5"
    >
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss meeting next steps"
        className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      <p className="text-meta font-semibold uppercase tracking-[0.12em] text-foreground">
        Your meeting is ready
      </p>
      <h2 id={`next-steps-${meetingId}`} className="mt-1.5 pr-8 text-h3 font-semibold text-foreground">
        What would you like to do next?
      </h2>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <NextStepButton
          label="Ask a question"
          description="Get an answer with citations."
          onClick={onAsk}
          icon="ask"
        />
        <NextStepButton
          label="Search your meetings"
          description="Find this or any other passage."
          onClick={onSearch}
          icon="search"
        />
        <NextStepButton
          label="Track action items"
          description="Edit owners and check off tasks."
          onClick={onActions}
          icon="actions"
        />
      </div>
    </section>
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
      className="group flex min-h-16 items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left transition-colors hover:border-ring hover:bg-accent sm:block sm:px-3.5"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-accent text-foreground">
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
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10ZM13.5 13.5l-3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (icon === "actions") {
    return (
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path d="M3 4.5l1.5 1.5L7 2.5M3 11.5l1.5 1.5L7 9.5M9 4.5h4M9 11.5h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M2.5 3a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H7l-4.5 3V3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M5.5 5h5M5.5 8h3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
