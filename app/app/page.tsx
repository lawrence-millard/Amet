// ─── Dashboard — list of user's meetings ─────────────────────────────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";

import { StatusBadge } from "@/components/StatusBadge";

interface Meeting {
  id: string;
  title: string;
  sourceType: string;
  audioDurationSeconds: number | null;
  language: string;
  status: string;
  createdAt: string;
}

export default function DashboardPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMeetings = useCallback(async () => {
    try {
      const res = await fetch("/api/meetings");
      if (!res.ok) return;
      const data = await res.json();
      setMeetings(data.meetings ?? []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) fetchMeetings();
  }, [isLoaded, isSignedIn, fetchMeetings]);

  if (!isLoaded) {
    return (
      <div className="mx-auto max-w-app px-6 py-16 lg:px-10">
        <p className="text-ui text-ink-2">Loading…</p>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-app px-6 py-16 lg:px-10">
        <p className="text-ui text-ink-2">Sign in to view your meetings.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
      <div className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold tracking-tight text-ink">
          Meetings
        </h1>
        <Link
          href="/app/upload"
          className="inline-flex h-9 items-center gap-2 rounded-md bg-accent px-4 text-ui font-medium text-accent-on transition-colors duration-150 ease-out-soft hover:bg-accent-strong no-underline"
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 14 14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M7 2.5v9M2.5 7h9"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          New meeting
        </Link>
      </div>

      <div className="mt-6">
        {loading ? (
          <p className="text-ui text-ink-2">Loading…</p>
        ) : meetings.length === 0 ? (
          <EmptyState />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-card">
            {meetings.map((m) => (
              <li key={m.id}>
                <Link
                  href={`/app/meetings/${m.id}`}
                  className="group flex items-center gap-4 px-5 py-4 no-underline transition-colors duration-150 ease-out-soft hover:bg-surface-2/60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-ui font-medium text-ink">
                      {m.title}
                    </p>
                    <p className="mt-0.5 text-meta text-ink-3 tabular-nums">
                      {m.createdAt
                        ? new Date(m.createdAt).toLocaleDateString("en-GB", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : ""}
                      {m.audioDurationSeconds
                        ? ` · ${formatDuration(m.audioDurationSeconds)}`
                        : ""}
                      {m.sourceType === "paste" ? " · Pasted transcript" : " · Audio"}
                    </p>
                  </div>
                  <StatusBadge status={m.status} />
                  <svg
                    className="shrink-0 text-line-strong transition-colors duration-150 ease-out-soft group-hover:text-ink-3"
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path
                      d="M4.5 3 9 7l-4.5 4"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-16 text-center shadow-card">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent">
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 15V4m0 0 4.5 4.5M12 4 7.5 8.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
      </div>
      <h2 className="mt-5 font-display text-h2 text-ink">No meetings yet</h2>
      <p className="mx-auto mt-2 max-w-sm text-ui leading-relaxed text-ink-2">
        Upload a meeting recording or paste a transcript to get started.
      </p>
      <Link
        href="/app/upload"
        className="mt-6 inline-flex h-9 items-center rounded-md bg-accent px-4 text-ui font-medium text-accent-on transition-colors duration-150 ease-out-soft hover:bg-accent-strong no-underline"
      >
        Upload your first meeting
      </Link>
    </div>
  );
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins === 0) return `${secs}s`;
  return `${mins}m ${secs}s`;
}
