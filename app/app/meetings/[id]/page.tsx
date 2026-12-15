// ─── Meeting detail page — status, summary, transcript, action items ────────

"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

interface MeetingData {
  meeting: {
    id: string;
    title: string;
    sourceType: string;
    audioFormat: string | null;
    audioDurationSeconds: number | null;
    language: string;
    status: string;
    createdAt: string;
  };
  jobs: Array<{
    id: string;
    jobType: string;
    status: string;
    attempt: number;
    maxAttempts: number;
    lastError: string | null;
    startedAt: string | null;
    completedAt: string | null;
  }>;
  transcript: Array<{
    id: string;
    segmentIndex: number;
    speakerLabel: string | null;
    startTimeSeconds: number;
    endTimeSeconds: number;
    text: string;
  }>;
  summary: {
    headings: Array<{ heading: string; content: string }>;
    rawText: string;
    generatedAt: string;
  } | null;
  actions: Array<{
    id: string;
    description: string;
    ownerHint: string | null;
    done: boolean;
  }>;
}

type Tab = "summary" | "transcript" | "actions";

export default function MeetingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [data, setData] = useState<MeetingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [retrying, setRetrying] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch(`/api/meetings/${id}`);
      if (!res.ok) {
        if (res.status === 404) setError("Meeting not found.");
        else setError("Failed to load meeting.");
        return;
      }
      const json = await res.json();
      setData(json);
    } catch {
      setError("Failed to load meeting.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Poll and auto-advance when processing
  useEffect(() => {
    if (!data) return;
    const status = data.meeting.status;
    if (status === "uploaded" || status === "processing") {
      // Check if there are pending jobs — if so, trigger processing
      const hasPending = data.jobs?.some((j) => j.status === "pending");
      if (hasPending) {
        fetch(`/api/meetings/${id}/process`, { method: "POST" })
          .then(() => fetchData())
          .catch(() => fetchData());
      } else {
        const interval = setInterval(fetchData, 3000);
        return () => clearInterval(interval);
      }
    }
  }, [data, fetchData, id]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await fetch(`/api/meetings/${id}/retry`, { method: "POST" });
      // Trigger processing
      await fetch(`/api/meetings/${id}/process`, { method: "POST" });
      await fetchData();
    } catch {
      // ignore
    }
    setRetrying(false);
  };

  const handleToggleAction = async (actionId: string, done: boolean) => {
    try {
      const res = await fetch(`/api/meetings/${id}/actions/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !done }),
      });
      if (res.ok) fetchData();
    } catch {
      // ignore
    }
  };

  const handleProcessUpload = async () => {
    try {
      await fetch(`/api/meetings/${id}/process`, { method: "POST" });
      fetchData();
    } catch {
      // ignore
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-ink-soft">Loading…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-5xl px-6 py-16">
        <p className="text-ink-soft">{error ?? "Meeting not found."}</p>
        <button
          onClick={() => router.push("/app")}
          className="mt-4 text-sm font-medium text-accent hover:text-accent-strong cursor-pointer"
        >
          ← Back to meetings
        </button>
      </div>
    );
  }

  const { meeting, jobs, transcript, summary, actions } = data;
  const isProcessing = meeting.status === "uploaded" || meeting.status === "processing";
  const isFailed = meeting.status === "failed";

  return (
    <div className="mx-auto max-w-5xl px-6 py-6">
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => router.push("/app")}
          className="mb-3 text-sm font-medium text-ink-soft hover:text-ink transition-colors cursor-pointer"
        >
          ← Back to meetings
        </button>
        <h1 className="text-2xl font-semibold tracking-tight text-ink">
          {meeting.title}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-ink-soft">
          <span>
            {new Date(meeting.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
          {meeting.audioDurationSeconds ? (
            <span>· {formatDuration(meeting.audioDurationSeconds)}</span>
          ) : null}
          <StatusBadge status={meeting.status} />
        </div>
      </div>

      {/* Processing state */}
      {isProcessing && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <p className="font-medium">Processing your meeting…</p>
          <p className="mt-1 text-amber-700">
            {meeting.status === "uploaded"
              ? "Click the button below to start processing."
              : "We're transcribing and generating your summary. This page updates automatically."}
          </p>
          {jobs.map((j) => (
            <p key={j.id} className="mt-1 text-xs text-amber-600">
              {j.jobType}: {j.status}
              {j.lastError ? ` (attempt ${j.attempt}: ${j.lastError})` : ""}
            </p>
          ))}
          {meeting.status === "uploaded" && (
            <button
              onClick={handleProcessUpload}
              className="mt-3 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-strong transition-colors cursor-pointer"
            >
              Start processing
            </button>
          )}
        </div>
      )}

      {/* Failed state */}
      {isFailed && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <p className="font-medium">Processing failed</p>
          {jobs
            .filter((j) => j.status === "failed")
            .map((j) => (
              <p key={j.id} className="mt-1 text-red-700">
                {j.jobType}: {j.lastError ?? "Unknown error"}
              </p>
            ))}
          <button
            onClick={handleRetry}
            disabled={retrying}
            className="mt-3 rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-strong transition-colors disabled:opacity-50 cursor-pointer"
          >
            {retrying ? "Retrying…" : "Retry"}
          </button>
        </div>
      )}

      {/* Tabs */}
      {meeting.status === "completed" && (
        <>
          <div className="flex gap-0 border-b border-line mb-6">
            {(
              [
                ["summary", "Summary"],
                ["transcript", "Transcript"],
                ["actions", `Actions (${actions.filter((a) => !a.done).length})`],
              ] as [Tab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setTab(key)}
                className={`px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer border-b-2 -mb-px ${
                  tab === key
                    ? "border-accent text-ink"
                    : "border-transparent text-ink-soft hover:text-ink"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Summary tab */}
          {tab === "summary" && summary && (
            <div className="space-y-6">
              {summary.headings.map((h, i) => (
                <div key={i}>
                  <h2 className="text-lg font-semibold text-ink">
                    {h.heading}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-ink-soft whitespace-pre-wrap">
                    {h.content}
                  </p>
                </div>
              ))}
              {summary.generatedAt && (
                <p className="text-xs text-ink-soft/60">
                  Generated{" "}
                  {new Date(summary.generatedAt).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              )}
            </div>
          )}

          {/* Transcript tab */}
          {tab === "transcript" && (
            <div className="space-y-3">
              {transcript.length === 0 ? (
                <p className="text-sm text-ink-soft">
                  No transcript available.
                </p>
              ) : (
                transcript.map((seg) => (
                  <div
                    key={seg.id}
                    className="flex gap-3 text-sm group"
                  >
                    <span className="mt-0.5 shrink-0 text-xs tabular-nums text-ink-soft/60 min-w-[3.5rem]">
                      {formatTime(seg.startTimeSeconds)}
                    </span>
                    {seg.speakerLabel && (
                      <span className="mt-0.5 shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-accent/10 text-xs font-medium text-accent-strong">
                        {seg.speakerLabel}
                      </span>
                    )}
                    <p className="leading-relaxed text-ink flex-1">
                      {seg.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Actions tab */}
          {tab === "actions" && (
            <div>
              {actions.length === 0 ? (
                <p className="text-sm text-ink-soft">
                  No action items extracted.
                </p>
              ) : (
                <ul className="divide-y divide-line rounded-lg border border-line bg-white">
                  {actions.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-start gap-3 px-4 py-3"
                    >
                      <button
                        onClick={() => handleToggleAction(a.id, a.done)}
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 transition-colors cursor-pointer ${
                          a.done
                            ? "border-accent bg-accent"
                            : "border-line hover:border-accent/50"
                        }`}
                      >
                        {a.done && (
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 12 12"
                            fill="none"
                          >
                            <path
                              d="M2.5 6l2.5 2.5L9.5 3.5"
                              stroke="white"
                              strokeWidth="1.5"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        )}
                      </button>
                      <div
                        className={`flex-1 min-w-0 ${
                          a.done ? "line-through text-ink-soft/60" : ""
                        }`}
                      >
                        <p className="text-sm text-ink">{a.description}</p>
                        {a.ownerHint && (
                          <p className="mt-0.5 text-xs text-ink-soft">
                            Suggested owner: {a.ownerHint}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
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

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  if (mins === 0) return `${Math.floor(seconds)}s`;
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}
