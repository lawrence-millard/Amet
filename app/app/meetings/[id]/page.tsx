// ─── Meeting detail page — status, summary, transcript, action items ────────

"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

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

type Tab = "summary" | "transcript" | "actions";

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
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
      // Worker picks up pending jobs automatically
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
      <div className="mx-auto max-w-app px-6 py-16 lg:px-10">
        <p className="text-ui text-ink-2">Loading…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-app px-6 py-16 lg:px-10">
        <p className="text-ui text-ink-2">{error ?? "Meeting not found."}</p>
        <button
          onClick={() => router.push("/app")}
          className="mt-4 text-ui-sm font-medium text-accent transition-colors duration-150 ease-out-soft hover:text-accent-strong cursor-pointer"
        >
          All meetings
        </button>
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
  ];

  return (
    <div className="mx-auto max-w-app px-6 pb-20 pt-6 lg:px-10">
      <div className="mx-auto max-w-reading">
        <button
          onClick={() => router.push("/app")}
          className="inline-flex items-center gap-1.5 text-ui-sm font-medium text-ink-2 transition-colors duration-150 ease-out-soft hover:text-ink cursor-pointer"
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
        <h1 className="mt-3 text-h1 font-semibold tracking-tight text-ink">
          {meeting.title}
        </h1>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 text-ui-sm text-ink-2">
          <span>
            {new Date(meeting.createdAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </span>
          {meeting.audioDurationSeconds ? (
            <>
              <span className="text-ink-3" aria-hidden="true">·</span>
              <span className="tabular-nums">
                {formatDuration(meeting.audioDurationSeconds)}
              </span>
            </>
          ) : null}
          <span className="text-ink-3" aria-hidden="true">·</span>
          <span>
            {meeting.sourceType === "paste" ? "Pasted transcript" : "Audio recording"}
          </span>
          <StatusBadge status={meeting.status} />
        </div>

        {/* Processing state */}
        {isProcessing && (
          <div className="mt-7 rounded-lg border border-warn/25 bg-warn-soft px-5 py-4">
            <p className="text-ui font-semibold text-warn">
              Processing your meeting
            </p>
            <p className="mt-1 text-ui-sm leading-relaxed text-warn">
              This page updates automatically — you can leave it and come back.
            </p>
            <ol className="mt-4 space-y-2.5">
              {sortedJobs.map((j) => (
                <li
                  key={j.id}
                  className={`flex items-center gap-2.5 text-ui-sm ${
                    j.status === "pending" ? "text-warn/70" : "text-warn"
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
                <li className="flex items-center gap-2.5 text-ui-sm text-warn">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-current animate-pulse-soft"
                    aria-hidden="true"
                  />
                  Preparing — waiting for the first worker pass
                </li>
              )}
            </ol>
            <div
              className="mt-4 h-1 overflow-hidden rounded-full bg-warn/20"
              role="progressbar"
              aria-label="Processing meeting"
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div className="h-full w-1/3 rounded-full bg-warn animate-progress" />
            </div>
          </div>
        )}

        {/* Static skeleton — content appears without animation when it lands */}
        {isProcessing && (
          <div className="mt-7 space-y-2" aria-hidden="true">
            <div className="h-4 w-28 rounded-sm bg-surface-2" />
            <div className="h-3.5 w-full rounded-sm bg-surface-2" />
            <div className="h-3.5 w-11/12 rounded-sm bg-surface-2" />
            <div className="h-3.5 w-2/3 rounded-sm bg-surface-2" />
          </div>
        )}

        {/* Failed state */}
        {isFailed && (
          <div className="mt-7 rounded-lg border border-danger/20 bg-danger-soft px-5 py-4">
            <p className="text-ui font-semibold text-danger">
              Processing failed
            </p>
            <p className="mt-1 text-ui-sm leading-relaxed text-danger">
              The meeting wasn&apos;t processed to the end. You can retry — if
              it keeps failing, the recording is kept so nothing is lost.
            </p>
            {jobs
              .filter((j) => j.status === "failed")
              .map((j) => (
                <p key={j.id} className="mt-2 text-ui-sm text-danger">
                  {JOB_LABELS[j.jobType] ?? j.jobType}:{" "}
                  {j.lastError ?? "Unknown error"}
                </p>
              ))}
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="mt-4 inline-flex h-9 items-center rounded-md border border-danger/30 bg-surface px-4 text-ui font-medium text-danger transition-colors duration-150 ease-out-soft hover:bg-danger-soft disabled:pointer-events-none disabled:opacity-50 cursor-pointer"
            >
              {retrying ? "Retrying…" : "Retry processing"}
            </button>
          </div>
        )}

        {/* Tabs */}
        {meeting.status === "completed" && (
          <>
            <div
              className="mt-7 flex gap-1 border-b border-line"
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
                  className={`-mb-px flex items-center gap-1.5 border-b-2 px-3.5 pb-3 pt-2 text-ui font-medium transition-colors duration-150 ease-out-soft cursor-pointer ${
                    tab === t.key
                      ? "border-accent text-ink"
                      : "border-transparent text-ink-2 hover:text-ink"
                  }`}
                >
                  {t.label}
                  {t.key === "actions" && (
                    <span className="rounded-full bg-surface-2 px-1.5 py-0.5 text-meta text-ink-2 tabular-nums">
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
                    {summary.headings.map((h, i) => (
                      <div key={i} className={i === 0 ? "" : "mt-9"}>
                        <h2 className="text-h3 font-semibold text-ink">
                          {h.heading}
                        </h2>
                        <p className="mt-2.5 whitespace-pre-wrap text-ui leading-relaxed text-ink-2">
                          {h.content}
                        </p>
                      </div>
                    ))}
                    {summary.generatedAt && (
                      <p className="mt-9 border-t border-line pt-5 text-meta text-ink-3">
                        Summary generated{" "}
                        {formatGenerated(summary.generatedAt)} — grounded in the
                        transcript, with nothing added.
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-ui text-ink-2">No summary available.</p>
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
                  <p className="text-ui text-ink-2">
                    No transcript available.
                  </p>
                ) : (
                  <div className="divide-y divide-line/70">
                    {groupSpeakers(transcript).map((group) => (
                      <div
                        key={group.key}
                        className="flex gap-3 py-5 first:pt-0 last:pb-0 sm:gap-4"
                      >
                        <span className="mt-1 w-11 shrink-0 text-meta tabular-nums text-ink-3">
                          {formatTime(group.startTimeSeconds)}
                        </span>
                        <div className="min-w-0">
                          <p className="text-ui-sm font-semibold text-ink">
                            {group.speakerLabel}
                          </p>
                          <p className="mt-1 text-ui leading-relaxed text-ink">
                            {group.texts.join(" ")}
                          </p>
                        </div>
                      </div>
                    ))}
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
                  <p className="text-ui text-ink-2">
                    No action items extracted.
                  </p>
                ) : (
                  <>
                    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                      {actions.map((a) => (
                        <li key={a.id} className="flex items-start gap-3 px-5 py-4">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={a.done}
                            aria-label={a.done ? "Mark as not done" : "Mark as done"}
                            onClick={() => handleToggleAction(a.id, a.done)}
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-sm border transition-colors duration-150 ease-out-soft cursor-pointer ${
                              a.done
                                ? "border-accent bg-accent"
                                : "border-line-strong bg-surface hover:border-accent/60"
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
                                  className="text-accent-on"
                                />
                              </svg>
                            )}
                          </button>
                          <div className="min-w-0">
                            <p
                              className={`text-ui ${
                                a.done ? "text-ink-3 line-through" : "text-ink"
                              }`}
                            >
                              {a.description}
                            </p>
                            {a.ownerHint && (
                              <p className="mt-1 text-meta text-ink-3">
                                Suggested owner: {a.ownerHint}
                              </p>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 text-meta text-ink-3">
                      Action items are extracted from the transcript. Owners are
                      suggestions, not assignments.
                    </p>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const TABS_KEYS = { summary: 0, transcript: 1, actions: 2 } as const;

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
          className="text-warn/40"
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

interface SpeakerGroup {
  key: string;
  speakerLabel: string;
  startTimeSeconds: number;
  texts: string[];
}

function groupSpeakers(
  transcript: MeetingData["transcript"],
): SpeakerGroup[] {
  const groups: SpeakerGroup[] = [];
  for (const seg of transcript) {
    const label = seg.speakerLabel ?? "Unknown speaker";
    const last = groups[groups.length - 1];
    if (last && last.speakerLabel === label) {
      last.texts.push(seg.text);
    } else {
      groups.push({
        key: seg.id,
        speakerLabel: label,
        startTimeSeconds: seg.startTimeSeconds,
        texts: [seg.text],
      });
    }
  }
  return groups;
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
