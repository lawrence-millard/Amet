// ─── Dashboard — list of user's meetings ─────────────────────────────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState, useCallback } from "react";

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
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-ink-soft">Loading…</p>
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-ink-soft">Sign in to view your meetings.</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          Meetings
        </h1>
        <Link
          href="/app/upload"
          className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong transition-colors no-underline"
        >
          <PlusIcon />
          New meeting
        </Link>
      </div>

      {loading ? (
        <p className="text-ink-soft">Loading…</p>
      ) : meetings.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="divide-y divide-line rounded-lg border border-line bg-white">
          {meetings.map((m) => (
            <li key={m.id}>
              <Link
                href={`/app/meetings/${m.id}`}
                className="flex items-center justify-between px-6 py-4 no-underline hover:bg-surface/50 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-ink truncate">{m.title}</h3>
                  <p className="mt-0.5 text-sm text-ink-soft">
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
                    {m.sourceType === "paste" ? " · Pasted" : ""}
                  </p>
                </div>
                <StatusBadge status={m.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    uploaded: "bg-blue-50 text-blue-700",
    processing: "bg-amber-50 text-amber-700",
    completed: "bg-green-50 text-green-700",
    failed: "bg-red-50 text-red-700",
  };
  const labels: Record<string, string> = {
    uploaded: "Uploaded",
    processing: "Processing",
    completed: "Ready",
    failed: "Failed",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${colors[status] ?? "bg-gray-50 text-gray-600"}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === "processing" ? "animate-pulse" : ""
        } ${
          status === "completed"
            ? "bg-green-500"
            : status === "failed"
              ? "bg-red-500"
              : status === "processing"
                ? "bg-amber-500"
                : "bg-blue-500"
        }`}
      />
      {labels[status] ?? status}
    </span>
  );
}

function EmptyState() {
  return (
    <div className="rounded-lg border border-line bg-white px-6 py-20 text-center">
      <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-surface">
        <UploadIconLarge />
      </div>
      <h2 className="text-lg font-semibold text-ink">
        No meetings yet
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        Upload a meeting recording or paste a transcript to get started.
      </p>
      <Link
        href="/app/upload"
        className="mt-6 inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent-strong transition-colors no-underline"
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

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 3v10M3 8h10"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function UploadIconLarge() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}
