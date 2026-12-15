// ─── Meeting detail page — status, summary, transcript, actions, ask ────────

"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppState } from "@/components/AppState";
import { MeetingNextSteps } from "@/components/MeetingNextSteps";
import { StatusBadge } from "@/components/StatusBadge";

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

type Tab = "summary" | "transcript" | "actions" | "ask";

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "summary", label: "Summary" },
  { key: "transcript", label: "Transcript" },
];

const JOB_LABELS: Record<string, string> = {
  transcription: "Transcribing audio",
  summary: "Writing the summary",
  action_items: "Extracting action items",
};

const JOB_ORDER: Record<string, number> = {
  transcription: 0,
  summary: 1,
  action_items: 2,
};

export default function MeetingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [data, setData] = useState<MeetingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("summary");
  const [retrying, setRetrying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Ask state
  const [askQuestion, setAskQuestion] = useState("");
  const [askLoading, setAskLoading] = useState(false);
  const [askResult, setAskResult] = useState<{
    answer: string;
    answered: boolean;
    citations: Array<{ segmentId: string; textSnippet: string }>;
  } | null>(null);
  const [askError, setAskError] = useState<string | null>(null);
  const askInputRef = useRef<HTMLInputElement>(null);
  const [highlightedSegment, setHighlightedSegment] = useState<string | null>(
    null,
  );
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Action item edit state
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const [savingAction, setSavingAction] = useState(false);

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
      setError(null);
    } catch {
      setError("Failed to load meeting.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Poll when processing (worker handles the actual work)
  useEffect(() => {
    if (!data) return;
    const status = data.meeting.status;
    if (status === "uploaded" || status === "processing") {
      const interval = setInterval(fetchData, 3000);
      return () => clearInterval(interval);
    }
  }, [data, fetchData]);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await fetch(`/api/meetings/${id}/retry`, { method: "POST" });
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

  const startEditAction = (action: MeetingData["actions"][number]) => {
    setEditingActionId(action.id);
    setEditDescription(action.description);
    setEditOwner(action.ownerHint ?? "");
  };

  const handleSaveAction = async (actionId: string) => {
    if (!editDescription.trim()) return;
    setSavingAction(true);
    try {
      const res = await fetch(`/api/meetings/${id}/actions/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: editDescription.trim(),
          ownerHint: editOwner.trim(),
        }),
      });
      if (res.ok) {
        setEditingActionId(null);
        fetchData();
      }
    } catch {
      // ignore
    }
    setSavingAction(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await fetch(`/api/meetings/${id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/app");
      } else {
        setError("Failed to delete meeting.");
      }
    } catch {
      setError("Failed to delete meeting.");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = (format: string) => {
    window.open(`/api/meetings/${id}/export?format=${format}`, "_blank");
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askQuestion.trim()) return;

    setAskLoading(true);
    setAskError(null);
    setAskResult(null);

    try {
      const res = await fetch(`/api/meetings/${id}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: askQuestion.trim() }),
      });
      const json = await res.json();
      if (res.ok) {
        setAskResult({
          answer: json.answer,
          answered: json.answered,
          citations: json.citations ?? [],
        });
      } else {
        setAskError(json.error ?? "Failed to get an answer.");
      }
    } catch {
      setAskError("Network error — please try again.");
    } finally {
      setAskLoading(false);
    }
  };

  // The transcript panel only mounts for completed or failed meetings, so a
  // deep link into a still-processing meeting is kept here until polling
  // renders the panel and the jump can land.
  const [pendingSegment, setPendingSegment] = useState<string | null>(null);
  const highlightedRef = useRef<string | null>(null);

  const tryJump = useCallback((segmentId: string): boolean => {
    const el = document.getElementById(`seg-${segmentId}`);
    if (!el) return false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (highlightedRef.current !== segmentId) {
      setHighlightedSegment(segmentId);
      highlightedRef.current = segmentId;
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => {
        setHighlightedSegment(null);
        highlightedRef.current = null;
      }, 3000);
    }
    return true;
  }, []);

  const jumpToSegment = useCallback(
    (segmentId: string) => {
      setTab("transcript");
      setPendingSegment(segmentId);
    },
    [],
  );

  // Consumes the pending jump once the transcript panel is on screen; polling
  // updates re-run this until the panel mounts for a processing meeting.
  useEffect(() => {
    if (!pendingSegment) return;
    if (tryJump(pendingSegment)) setPendingSegment(null);
  }, [pendingSegment, data, tryJump]);

  // Deep link from search results: /app/meetings/:id?segment=:segmentId
  useEffect(() => {
    if (!data) return;
    const segmentId = new URLSearchParams(window.location.search).get(
      "segment",
    );
    if (!segmentId) return;
    jumpToSegment(segmentId);
    window.history.replaceState(null, "", window.location.pathname);
  }, [data, jumpToSegment]);

  const activateTab = (next: Tab) => {
    setTab(next);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    const keys = Object.keys(TABS_KEYS) as Tab[];
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % keys.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + keys.length) % keys.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = keys.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    const next = keys[nextIndex];
    activateTab(next);
    tabRefs.current[nextIndex]?.focus();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-reading px-6 py-10 sm:py-12">
        <AppState
          variant="loading"
          title="Loading your meeting"
          description="Getting the transcript, summary, and action items ready."
        />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-reading px-6 py-10 sm:py-12">
        <AppState
          variant="error"
          title={error ?? "Meeting not found."}
          description="Try loading it again, or return to your meeting archive."
        >
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setError(null);
              void fetchData();
            }}
            className="inline-flex h-10 items-center rounded-md border border-destructive/32 bg-card px-4 text-ui font-medium text-destructive-foreground transition-colors hover:bg-destructive/8"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => router.push("/app")}
            className="inline-flex h-10 items-center rounded-md px-4 text-ui font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
          >
            All meetings
          </button>
        </AppState>
      </div>
    );
  }

  const { meeting, jobs, transcript, summary, actions } = data;
  const isProcessing =
    meeting.status === "uploaded" || meeting.status === "processing";
  const isFailed = meeting.status === "failed";
  const sortedJobs = [...jobs].sort(
    (a, b) => (JOB_ORDER[a.jobType] ?? 9) - (JOB_ORDER[b.jobType] ?? 9),
  );
  const openActions = actions.filter((a) => !a.done).length;
  const tabs: Array<{ key: Tab; label: string; count?: number }> = [
    ...TABS,
    { key: "actions", label: "Actions", count: openActions },
    { key: "ask", label: "Ask" },
  ];

  return (
    <div className="mx-auto max-w-app px-6 pb-20 pt-6 lg:px-10">
      <div className="mx-auto max-w-reading">
        <button
          onClick={() => router.push("/app")}
          className="inline-flex items-center gap-1.5 text-ui-sm font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:text-foreground cursor-pointer"
        >
          <svg
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M7.5 1.5 3 6l4.5 4.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          All meetings
        </button>

        {/* Title and meta row */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="mt-3 break-words text-h1 font-semibold tracking-tight text-foreground">
              {meeting.title}
            </h1>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-ui-sm text-muted-foreground">
              <span>
                {new Date(meeting.createdAt).toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
              {meeting.audioDurationSeconds ? (
                <>
                  <span className="text-muted-foreground" aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatDuration(meeting.audioDurationSeconds)}
                  </span>
                </>
              ) : null}
              <span className="text-muted-foreground" aria-hidden="true">·</span>
              <span>
                {meeting.sourceType === "paste" ? "Pasted transcript" : "Audio recording"}
              </span>
              <StatusBadge status={meeting.status} />
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex w-full flex-wrap items-center gap-2 pt-1 sm:w-auto sm:shrink-0 sm:pt-3">
            {/* Export */}
            <details className="relative">
              <summary className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-md border border-input bg-card px-3 text-ui-sm font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground [&::-webkit-details-marker]:hidden">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M7 1.5v8M3.5 6 7 9.5 10.5 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  <path d="M1.5 10.5v1a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Export
              </summary>
              <div className="absolute left-0 top-full z-10 min-w-40 pt-1 sm:left-auto sm:right-0">
                <div className="rounded-lg border border-border bg-card px-1 py-1 shadow-raised">
                  <button
                    type="button"
                    onClick={() => handleExport("md")}
                    className="block w-full rounded-md px-3 py-2 text-left text-ui-sm text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport("pdf")}
                    className="block w-full rounded-md px-3 py-2 text-left text-ui-sm text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    PDF (.pdf)
                  </button>
                </div>
              </div>
            </details>

            {/* Delete */}
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-ui-sm font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:border-destructive/32 hover:text-destructive-foreground cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M2.5 4h9M5.5 4V3a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v1M3.5 4v7a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1V4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Delete
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="inline-flex h-9 items-center rounded-md border border-input bg-card px-3 text-ui-sm font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="inline-flex h-9 items-center rounded-md bg-destructive px-3 text-ui-sm font-medium text-white transition-colors duration-150 ease-out-soft hover:bg-destructive/90 cursor-pointer disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Confirm"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Awaiting upload state — the audio never finished uploading */}
        {meeting.status === "awaiting_upload" && (
          <div className="mt-7 rounded-lg border border-info/32 bg-info/8 px-5 py-4">
            <p className="text-ui font-semibold text-info-foreground">
              Waiting for the audio upload
            </p>
            <p className="mt-1 text-ui-sm leading-relaxed text-info-foreground">
              The audio upload did not finish, so processing has not started.
              Nothing is lost — start again from New meeting and pick the same
              recording, or delete this meeting if you no longer need it.
            </p>
            <button
              onClick={() => router.push("/app/upload")}
              className="mt-4 inline-flex h-9 items-center rounded-md border border-info/32 bg-card px-4 text-ui font-medium text-info-foreground transition-colors duration-150 ease-out-soft hover:bg-info/8 cursor-pointer"
            >
              Upload the recording again
            </button>
          </div>
        )}

        {/* Processing state */}
        {isProcessing && (
          <div className="mt-7 rounded-lg border border-warning/32 bg-warning/10 px-5 py-4">
            <p className="text-ui font-semibold text-warning-foreground">
              Processing your meeting
            </p>
            <p className="mt-1 text-ui-sm leading-relaxed text-warning-foreground">
              This page updates automatically — you can leave it and come back.
            </p>
            <ol className="mt-4 space-y-2.5">
              {sortedJobs.map((j) => (
                <li
                  key={j.id}
                  className={`flex items-center gap-2.5 text-ui-sm ${
                    j.status === "pending" ? "text-warning-foreground/80" : "text-warning-foreground"
                  }`}
                >
                  <JobStepIcon status={j.status} />
                  {JOB_LABELS[j.jobType] ?? j.jobType}
                  {j.status === "completed" && " — done"}
                  {j.status === "running" && " — in progress"}
                  {j.status === "pending" && " — queued"}
                </li>
              ))}
              {jobs.length === 0 && (
                <li className="flex items-center gap-2.5 text-ui-sm text-warning-foreground">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-current animate-pulse-soft"
                    aria-hidden="true"
                  />
                  Preparing — waiting for the first worker pass
                </li>
              )}
            </ol>
            <div
              className="mt-4 h-1 overflow-hidden rounded-full bg-warning/20"
              role="progressbar"
              aria-label="Processing meeting"
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full w-1/3 rounded-full bg-warning animate-progress" />
            </div>
          </div>
        )}

        {/* Static skeleton */}
        {isProcessing && (
          <div className="mt-7 space-y-2" aria-hidden="true">
            <div className="h-4 w-28 rounded-sm bg-muted" />
            <div className="h-3.5 w-full rounded-sm bg-muted" />
            <div className="h-3.5 w-11/12 rounded-sm bg-muted" />
            <div className="h-3.5 w-2/3 rounded-sm bg-muted" />
          </div>
        )}

        {/* Failed state */}
        {isFailed && (
          <div className="mt-7 rounded-lg border border-destructive/32 bg-destructive/8 px-5 py-4">
            <p className="text-ui font-semibold text-destructive-foreground">
              Processing failed
            </p>
            <p className="mt-1 text-ui-sm leading-relaxed text-destructive-foreground">
              The meeting wasn&apos;t processed to the end. You can retry — if
              it keeps failing, the recording is kept so nothing is lost.
            </p>
            {jobs
              .filter((j) => j.status === "failed")
              .map((j) => (
                <p key={j.id} className="mt-2 text-ui-sm text-destructive-foreground">
                  {JOB_LABELS[j.jobType] ?? j.jobType}:{" "}
                  {j.lastError ?? "Unknown error"}
                </p>
              ))}
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="mt-4 inline-flex h-9 items-center rounded-md border border-destructive/32 bg-card px-4 text-ui font-medium text-destructive-foreground transition-colors duration-150 ease-out-soft hover:bg-destructive/8 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              {retrying ? "Retrying…" : "Retry processing"}
            </button>
          </div>
        )}

        {/* Tabs */}
        {(meeting.status === "completed" || meeting.status === "failed") && (
          <>
            <div
              className="mt-7 flex gap-1 border-b border-border"
              role="tablist"
              aria-label="Meeting views"
            >
              {tabs.map((t, i) => (
                <button
                  key={t.key}
                  ref={(el) => {
                    tabRefs.current[i] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${t.key}`}
                  aria-selected={tab === t.key}
                  aria-controls={`panel-${t.key}`}
                  tabIndex={tab === t.key ? 0 : -1}
                  onClick={() => activateTab(t.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, i)}
                  className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 pb-3 pt-2 text-ui font-medium sm:px-3.5 transition-colors duration-150 ease-out-soft cursor-pointer ${
                    tab === t.key
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t.label}
                  {t.key === "actions" && (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-meta text-muted-foreground tabular-nums">
                      {t.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Summary panel */}
            {tab === "summary" && (
              <section
                id="panel-summary"
                role="tabpanel"
                aria-labelledby="tab-summary"
                className="pt-7"
              >
                {summary ? (
                  <>
                    {meeting.status === "completed" && (
                      <MeetingNextSteps
                        meetingId={meeting.id}
                        onAsk={() => {
                          setTab("ask");
                          window.setTimeout(() => askInputRef.current?.focus(), 0);
                        }}
                        onSearch={() => router.push("/app?focus=search")}
                        onActions={() => setTab("actions")}
                      />
                    )}
                    {summary.headings.map((h, i) => (
                      <div key={i} className={i === 0 ? "" : "mt-9"}>
                        <h2 className="text-h3 font-semibold text-foreground">
                          {h.heading}
                        </h2>
                        <p className="mt-2.5 whitespace-pre-wrap text-ui leading-relaxed text-muted-foreground">
                          {h.content}
                        </p>
                      </div>
                    ))}
                    {summary.generatedAt && (
                      <p className="mt-9 border-t border-border pt-5 text-meta text-muted-foreground">
                        Summary generated{" "}
                        {formatGenerated(summary.generatedAt)} — grounded in the
                        transcript, with nothing added.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-ui text-muted-foreground">No summary available.</p>
                )}
              </section>
            )}

            {/* Transcript panel */}
            {tab === "transcript" && (
              <section
                id="panel-transcript"
                role="tabpanel"
                aria-labelledby="tab-transcript"
                className="pt-7"
                tabIndex={0}
              >
                {transcript.length === 0 ? (
                  <p className="text-ui text-muted-foreground">
                    No transcript available.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {transcript.map((seg, i) => {
                      const label = seg.speakerLabel;
                      const prevLabel = transcript[i - 1]?.speakerLabel ?? null;
                      const showSpeaker = label !== null && label !== prevLabel;
                      return (
                        <div
                          key={seg.id}
                          id={`seg-${seg.id}`}
                          className={`-mx-3 flex gap-3 rounded-md px-3 py-5 transition-colors duration-300 first:pt-0 last:pb-0 sm:gap-4 ${
                            highlightedSegment === seg.id ? "bg-accent" : ""
                          }`}
                        >
                          <span className="mt-1 w-11 shrink-0 text-meta tabular-nums text-muted-foreground">
                            {formatTime(seg.startTimeSeconds)}
                          </span>
                          <div className="min-w-0">
                            {showSpeaker && (
                              <p className="text-ui-sm font-semibold text-foreground">
                                {label}
                              </p>
                            )}
                            <p
                              className={`text-ui leading-relaxed text-foreground ${
                                showSpeaker ? "mt-1" : ""
                              }`}
                            >
                              {seg.text}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Actions panel */}
            {tab === "actions" && (
              <section
                id="panel-actions"
                role="tabpanel"
                aria-labelledby="tab-actions"
                className="pt-7"
                tabIndex={0}
              >
                {actions.length === 0 ? (
                  <p className="text-ui text-muted-foreground">
                    No action items extracted.
                  </p>
                ) : (
                  <>
                    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                      {actions.map((a) => (
                        <li key={a.id} className="flex items-start gap-3 px-5 py-4">
                          {editingActionId !== a.id && (
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={a.done}
                              aria-label={a.done ? "Mark as not done" : "Mark as done"}
                              onClick={() => handleToggleAction(a.id, a.done)}
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border transition-colors duration-150 ease-out-soft cursor-pointer ${
                                a.done
                                  ? "border-primary bg-primary"
                                  : "border-input bg-card hover:border-ring"
                              }`}
                            >
                              {a.done && (
                                <svg
                                  width="11"
                                  height="11"
                                  viewBox="0 0 12 12"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M2.5 6l2.5 2.5L9.5 3.5"
                                    stroke="currentColor"
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    className="text-primary-foreground"
                                  />
                                </svg>
                              )}
                            </button>
                          )}
                          {editingActionId === a.id ? (
                            <div className="min-w-0 flex-1">
                              <input
                                type="text"
                                value={editDescription}
                                onChange={(e) => setEditDescription(e.target.value)}
                                aria-label="Action item description"
                                className="w-full rounded-md border border-input bg-card px-3 py-2 text-ui text-foreground placeholder:text-muted-foreground/72 transition-colors duration-150 ease-out-soft hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24"
                              />
                              <input
                                type="text"
                                value={editOwner}
                                onChange={(e) => setEditOwner(e.target.value)}
                                placeholder="Owner (optional)"
                                aria-label="Action item owner"
                                className="mt-2 w-full rounded-md border border-input bg-card px-3 py-2 text-ui-sm text-foreground placeholder:text-muted-foreground/72 transition-colors duration-150 ease-out-soft hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24"
                              />
                              <div className="mt-2 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSaveAction(a.id)}
                                  disabled={savingAction || !editDescription.trim()}
                                  className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-ui-sm font-medium text-primary-foreground transition-colors duration-150 ease-out-soft hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingActionId(null)}
                                  className="inline-flex h-8 items-center rounded-md border border-input px-3 text-ui-sm text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-ui ${
                                  a.done ? "text-muted-foreground line-through" : "text-foreground"
                                }`}
                              >
                                {a.description}
                              </p>
                              {a.ownerHint && (
                                <p className="mt-1 text-meta text-muted-foreground">
                                  Suggested owner: {a.ownerHint}
                                </p>
                              )}
                            </div>
                          )}
                          {editingActionId !== a.id && (
                            <button
                              type="button"
                              onClick={() => startEditAction(a)}
                              aria-label={`Edit action item: ${a.description}`}
                              className="mt-0.5 shrink-0 rounded-md px-2 py-1 text-meta text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground cursor-pointer"
                            >
                              Edit
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 text-meta text-muted-foreground">
                      Action items are extracted from the transcript. Owners are
                      suggestions, not assignments.
                    </p>
                  </>
                )}
              </section>
            )}

            {/* Ask panel */}
            {tab === "ask" && (
              <section
                id="panel-ask"
                role="tabpanel"
                aria-labelledby="tab-ask"
                className="pt-7"
              >
                <p className="text-ui leading-relaxed text-muted-foreground">
                  Ask a question about this meeting. The answer comes from the
                  transcript only — nothing is invented.
                </p>

                <form onSubmit={handleAsk} className="mt-4">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      ref={askInputRef}
                      type="text"
                      value={askQuestion}
                      onChange={(e) => setAskQuestion(e.target.value)}
                      placeholder="What was decided about the Q4 roadmap?"
                      className="h-11 min-w-0 flex-1 rounded-md border border-input bg-card px-4 text-ui text-foreground placeholder:text-muted-foreground/72 transition-colors duration-150 ease-out-soft hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24"
                      disabled={askLoading}
                    />
                    <button
                      type="submit"
                      disabled={askLoading || !askQuestion.trim()}
                      className="inline-flex h-11 items-center justify-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground transition-colors duration-150 ease-out-soft hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
                    >
                      {askLoading ? (
                        <span className="flex items-center gap-2">
                          <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse-soft" />
                          Asking…
                        </span>
                      ) : (
                        "Ask"
                      )}
                    </button>
                  </div>
                </form>

                {askError && (
                  <div className="mt-4 rounded-lg border border-destructive/32 bg-destructive/8 px-4 py-3">
                    <p className="text-ui-sm text-destructive-foreground">{askError}</p>
                  </div>
                )}

                {askResult && (
                  <div className="mt-5">
                    <div className="rounded-lg border border-border bg-card p-5">
                      <p className="text-ui leading-relaxed text-foreground whitespace-pre-wrap">
                        {askResult.answer}
                      </p>
                      {!askResult.answered && (
                        <p className="mt-2 text-ui-sm text-muted-foreground">
                          The transcript does not contain this information.
                        </p>
                      )}
                    </div>

                    {askResult.citations.length > 0 && (
                      <div className="mt-4">
                        <h3 className="text-ui-sm font-semibold text-foreground">
                          Citations
                        </h3>
                        <ul className="mt-2 space-y-2">
                          {askResult.citations.map((c, i) => {
                            const cited = transcript.find(
                              (s) => s.id === c.segmentId,
                            );
                            return (
                              <li key={i}>
                                <button
                                  type="button"
                                  onClick={() => jumpToSegment(c.segmentId)}
                                  className="flex items-start gap-2 rounded-md px-3 py-2 text-left text-ui-sm text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent cursor-pointer w-full"
                                >
                                  {cited && (
                                    <span className="mt-0.5 shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-meta font-medium tabular-nums text-muted-foreground">
                                      {formatTime(cited.startTimeSeconds)}
                                    </span>
                                  )}
                                  <svg
                                    className="mt-0.5 shrink-0 text-foreground"
                                    width="14"
                                    height="14"
                                    viewBox="0 0 14 14"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="M5 3.5 2 7l3 3.5M9 10.5 12 7 9 3.5"
                                      stroke="currentColor"
                                      strokeWidth="1.5"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                  <span className="line-clamp-2">
                                    &ldquo;{c.textSnippet}&rdquo;
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const TABS_KEYS = { summary: 0, transcript: 1, actions: 2, ask: 3 } as const;

function JobStepIcon({ status }: { status: string }) {
  if (status === "completed") {
    return (
      <svg
        className="shrink-0"
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        aria-hidden="true"
      >
        <circle
          cx="7"
          cy="7"
          r="6.25"
          stroke="currentColor"
          strokeWidth="1.25"
          className="text-warning-foreground/50"
        />
        <path
          d="M4.2 7.2l1.9 1.9L10 5.2"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (status === "running") {
    return (
      <span
        className="h-1.5 w-1.5 shrink-0 rounded-full bg-current animate-pulse-soft"
        aria-hidden="true"
      />
    );
  }
  if (status === "failed") {
    return (
      <span
        className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-current"
        aria-hidden="true"
      >
        <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
          <path
            d="M2 2l4 4M6 2 2 6"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  return (
    <span
      className="h-1.5 w-1.5 shrink-0 rounded-full border border-current"
      aria-hidden="true"
    />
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

function formatGenerated(iso: string): string {
  const date = new Date(iso);
  return `${date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })}, ${date.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}
