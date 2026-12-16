// ─── Meeting detail page — status, summary, transcript, actions, ask ────────

"use client";

import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppState } from "@/components/AppState";
import { MeetingNextSteps } from "@/components/MeetingNextSteps";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CardPanel } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "@/components/ui/menu";
import { readApiError } from "@/lib/client-response";
import { createRequestGate } from "@/lib/request-gate";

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
  const [retryError, setRetryError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const dataGate = useRef(createRequestGate());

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
    const request = dataGate.current.begin();
    try {
      const res = await fetch(`/api/meetings/${id}`);
      if (!dataGate.current.isCurrent(request)) return;
      if (!res.ok) {
        if (res.status === 404) setError("Meeting not found.");
        else setError("Failed to load meeting.");
        return;
      }
      const json = await res.json();
      if (!dataGate.current.isCurrent(request)) return;
      setData(json);
      setError(null);
    } catch {
      if (dataGate.current.isCurrent(request)) setError("Failed to load meeting.");
    } finally {
      if (dataGate.current.isCurrent(request)) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    const gate = dataGate.current;
    void fetchData();
    return () => {
      gate.begin();
    };
  }, [fetchData]);

  const meetingStatus = data?.meeting.status;

  useEffect(() => {
    if (meetingStatus !== "uploaded" && meetingStatus !== "processing") return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      await fetchData();
      if (!cancelled) timer = setTimeout(poll, 3000);
    };
    timer = setTimeout(poll, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [meetingStatus, fetchData]);

  const handleRetry = async () => {
    setRetrying(true);
    setRetryError(null);
    try {
      const res = await fetch(`/api/meetings/${id}/retry`, { method: "POST" });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to retry processing."));
      await fetchData();
    } catch (cause) {
      setRetryError(cause instanceof Error ? cause.message : "Failed to retry processing.");
    } finally {
      setRetrying(false);
    }
  };

  const handleToggleAction = async (actionId: string, done: boolean) => {
    setActionError(null);
    try {
      const res = await fetch(`/api/meetings/${id}/actions/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !done }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to update the action item."));
      await fetchData();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Failed to update the action item.");
    }
  };

  const startEditAction = (action: MeetingData["actions"][number]) => {
    setActionError(null);
    setEditingActionId(action.id);
    setEditDescription(action.description);
    setEditOwner(action.ownerHint ?? "");
  };

  const handleSaveAction = async (actionId: string) => {
    if (!editDescription.trim()) return;
    setSavingAction(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/meetings/${id}/actions/${actionId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: editDescription.trim(),
          ownerHint: editOwner.trim(),
        }),
      });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to save the action item."));
      setEditingActionId(null);
      await fetchData();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Failed to save the action item.");
    } finally {
      setSavingAction(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/meetings/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(await readApiError(res, "Failed to delete meeting."));
      router.push("/app");
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Failed to delete meeting.");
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
    el.focus({ preventScroll: true });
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

  const focusTab = (next: Tab) => {
    activateTab(next);
    window.setTimeout(() => tabRefs.current[TABS_KEYS[next]]?.focus(), 0);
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
      <div className="mx-auto max-w-reading px-4 py-8 sm:px-6 sm:py-12">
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
      <div className="mx-auto max-w-reading px-4 py-8 sm:px-6 sm:py-12">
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
    <div className="mx-auto max-w-app px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="mx-auto max-w-reading">
        <Button variant="ghost" size="sm" onClick={() => router.push("/app")} className="-ml-2 text-muted-foreground">
          <svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M7.5 1.5 3 6l4.5 4.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
          All meetings
        </Button>

        <header className="mt-3">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
                <StatusBadge status={meeting.status} />
                <span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Meeting status: {statusAnnouncement(meeting.status)}</span>
                <span className="font-mono text-meta text-muted-foreground">{meeting.sourceType === "paste" ? "Pasted transcript" : "Audio recording"}</span>
              </div>
              <h1 className="break-words font-heading text-[2.5rem] leading-[1.04] tracking-[-0.045em] text-foreground sm:text-[3rem]">{meeting.title}</h1>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-ui-sm text-muted-foreground">
                <span>{formatDate(meeting.createdAt)}</span>
                {meeting.audioDurationSeconds ? <><span aria-hidden="true">·</span><span className="font-mono text-meta tabular-nums">{formatDuration(meeting.audioDurationSeconds)}</span></> : null}
              </div>
            </div>

            <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto sm:pt-1">
              <Menu>
                <MenuTrigger render={<Button variant="outline" size="lg" aria-label="Export meeting" className="rounded-sm" />}>
                  <DownloadIcon /> Export <ChevronDownIcon />
                </MenuTrigger>
                <MenuPopup align="end" className="w-48">
                  <MenuItem onClick={() => handleExport("md")}>Markdown <span className="ms-auto text-meta text-muted-foreground">.md</span></MenuItem>
                  <MenuItem onClick={() => handleExport("pdf")}>PDF <span className="ms-auto text-meta text-muted-foreground">.pdf</span></MenuItem>
                </MenuPopup>
              </Menu>
              <Button variant="ghost" size="lg" onClick={() => { setDeleteError(null); setConfirmDelete(true); }} aria-label="Delete meeting" className="text-muted-foreground hover:text-destructive-foreground">
                <TrashIcon /><span className="max-sm:inline sm:hidden">Delete</span>
              </Button>
            </div>
          </div>
        </header>

        {meeting.status === "awaiting_upload" && (
          <Alert variant="info" className="mt-7 px-4 py-4">
            <InfoIcon />
            <AlertTitle>Waiting for the audio upload</AlertTitle>
            <AlertDescription className="leading-relaxed">
              The audio upload did not finish, so processing has not started. Nothing is lost — start again from New meeting and pick the same recording, or delete this meeting if you no longer need it.
              <Button variant="outline" size="sm" onClick={() => router.push("/app/upload")} className="mt-1 w-fit">Upload the recording again</Button>
            </AlertDescription>
          </Alert>
        )}

        {isProcessing && (
          <section className="mt-7 border-y border-warning/30 bg-warning/4">
            <div className="px-4 py-5 sm:px-5">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-warning-foreground"><ProcessingIcon /></span>
                <div>
                  <h2 className="text-ui font-semibold text-warning-foreground">Processing your meeting</h2>
                  <p className="mt-1 text-ui-sm leading-relaxed text-muted-foreground">This page updates automatically — you can leave it and come back.</p>
                </div>
              </div>
              <ol className="mt-5 border-t border-warning/20">
                {sortedJobs.map((j) => (
                  <li key={j.id} className={`flex items-center gap-2.5 border-b border-warning/15 py-3 text-ui-sm ${j.status === "pending" ? "text-muted-foreground" : "text-foreground"}`}>
                    <JobStepIcon status={j.status} />
                    <span>{JOB_LABELS[j.jobType] ?? j.jobType}<span className="sr-only"> — {j.status}</span></span>
                  </li>
                ))}
                {jobs.length === 0 && <li className="flex items-center gap-2.5 text-ui-sm text-warning-foreground sm:col-span-3"><span className="size-1.5 shrink-0 rounded-full bg-current animate-pulse-soft" aria-hidden="true" />Preparing — waiting for the first worker pass</li>}
              </ol>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-warning/20" role="progressbar" aria-label="Processing meeting" aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full w-1/3 rounded-full bg-warning animate-progress" />
              </div>
            </div>
          </section>
        )}

        {isFailed && (
          <Alert variant="error" className="mt-7 px-4 py-4">
            <ErrorIcon />
            <AlertTitle>Processing failed</AlertTitle>
            <AlertDescription className="leading-relaxed text-destructive-foreground">
              The meeting wasn&apos;t processed to the end. You can retry — if it keeps failing, the recording is kept so nothing is lost.
              {jobs.filter((j) => j.status === "failed").map((j) => (
                <p key={j.id} className="mt-1">{JOB_LABELS[j.jobType] ?? j.jobType}: {j.lastError ?? "Unknown error"}</p>
              ))}
              {retryError && <p className="mt-2" role="alert">{retryError}</p>}
              <Button variant="destructive-outline" size="sm" onClick={handleRetry} loading={retrying} className="mt-1 w-fit">{retrying ? "Retrying…" : "Retry processing"}</Button>
            </AlertDescription>
          </Alert>
        )}

        {(meeting.status === "completed" || meeting.status === "failed") && (
          <div className="mt-8 border-y border-border">
            <div className="overflow-x-auto border-b border-foreground" role="tablist" aria-label="Meeting views">
              <div className="flex min-w-max gap-2">
                {tabs.map((t, i) => (
                  <button
                    key={t.key}
                    ref={(el) => { tabRefs.current[i] = el; }}
                    type="button"
                    role="tab"
                    id={`tab-${t.key}`}
                    aria-selected={tab === t.key}
                    aria-controls={`panel-${t.key}`}
                    tabIndex={tab === t.key ? 0 : -1}
                    onClick={() => activateTab(t.key)}
                    onKeyDown={(e) => handleTabKeyDown(e, i)}
                    className={`relative flex h-12 shrink-0 items-center gap-1.5 px-3 text-ui-sm font-medium outline-none after:absolute after:inset-x-0 after:bottom-0 after:h-px focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-4 ${
                      tab === t.key ? "text-foreground after:bg-primary" : "text-muted-foreground after:bg-transparent hover:text-foreground"
                    }`}
                  >
                    {t.label}
                    {t.key === "actions" && <Badge variant="secondary" size="sm" className="tabular-nums">{t.count}</Badge>}
                  </button>
                ))}
              </div>
            </div>

            {tab === "summary" && (
              <section id="panel-summary" role="tabpanel" aria-labelledby="tab-summary">
                <CardPanel className="p-5 sm:p-7">
                  {summary ? (
                    <>
                      {meeting.status === "completed" && (
                        <MeetingNextSteps
                          meetingId={meeting.id}
                          onAsk={() => { setTab("ask"); window.setTimeout(() => askInputRef.current?.focus(), 0); }}
                          onSearch={() => router.push("/app?focus=search")}
                          onActions={() => focusTab("actions")}
                        />
                      )}
                      <article className="mx-auto max-w-reading">
                        {summary.headings.map((h, i) => (
                          <section key={i} className={i === 0 ? "" : "mt-7 border-t border-border/70 pt-7"}>
                            <h2 className="font-heading text-xl font-semibold tracking-[-0.02em] text-foreground">{h.heading}</h2>
                            <p className="mt-3 whitespace-pre-wrap text-ui leading-[1.75] text-muted-foreground">{h.content}</p>
                          </section>
                        ))}
                        {summary.generatedAt && (
                          <p className="mt-8 border-t border-border pt-5 text-meta leading-relaxed text-muted-foreground">
                            Summary generated {formatGenerated(summary.generatedAt)} — grounded in the transcript, with nothing added.
                          </p>
                        )}
                      </article>
                    </>
                  ) : <PanelEmpty title="No summary available" description="A summary will appear here when processing completes." />}
                </CardPanel>
              </section>
            )}

            {tab === "transcript" && (
              <section id="panel-transcript" role="tabpanel" aria-labelledby="tab-transcript" tabIndex={0}>
                <CardPanel className="p-5 sm:p-7">
                  {transcript.length === 0 ? <PanelEmpty title="No transcript available" description="Transcript passages will appear here after transcription." /> : (
                    <div className="mx-auto max-w-reading">
                      <div className="mb-5 flex items-center justify-between gap-3">
                        <h2 className="text-ui-sm font-semibold text-foreground">Transcript</h2>
                        <span className="text-meta text-muted-foreground">{transcript.length} passages</span>
                      </div>
                      <div className="divide-y divide-border/70">
                        {transcript.map((seg, i) => {
                          const label = seg.speakerLabel;
                          const prevLabel = transcript[i - 1]?.speakerLabel ?? null;
                          const showSpeaker = label !== null && label !== prevLabel;
                          return (
                            <div key={seg.id} id={`seg-${seg.id}`} tabIndex={-1} className={`-mx-3 flex gap-3 border-l-2 px-3 py-5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:gap-4 ${highlightedSegment === seg.id ? "border-primary bg-accent" : "border-transparent"}`}>
                              <span className="mt-1 w-11 shrink-0 font-mono text-meta tabular-nums text-muted-foreground">{formatTime(seg.startTimeSeconds)}</span>
                              <div className="min-w-0">
                                {showSpeaker && <p className="text-ui-sm font-semibold text-foreground">{label}</p>}
                                <p className={`text-ui leading-[1.75] text-foreground ${showSpeaker ? "mt-1.5" : ""}`}>{seg.text}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardPanel>
              </section>
            )}

            {tab === "actions" && (
              <section id="panel-actions" role="tabpanel" aria-labelledby="tab-actions" tabIndex={0}>
                <CardPanel className="p-5 sm:p-7">
                  {actions.length === 0 ? <PanelEmpty title="No action items extracted" description="Tasks and owners found in the conversation will appear here." /> : (
                    <div className="mx-auto max-w-reading">
                      <div className="mb-5 flex items-center justify-between gap-3">
                        <h2 className="text-ui-sm font-semibold text-foreground">Action items</h2>
                        <span className="text-meta text-muted-foreground">{openActions} open · {actions.length} total</span>
                      </div>
                      {actionError && (
                        <Alert variant="error" className="mb-4">
                          <AlertDescription className="text-destructive-foreground">{actionError}</AlertDescription>
                        </Alert>
                      )}
                      <ul className="border-t border-foreground">
                        {actions.map((a) => (
                          <li key={a.id} className={`flex items-start gap-3 border-b border-border py-4 ${a.done ? "opacity-60" : ""}`}>
                            {editingActionId !== a.id && (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={a.done}
                                aria-label={`${a.done ? "Mark as not done" : "Mark as done"}: ${a.description}`}
                                onClick={() => handleToggleAction(a.id, a.done)}
                                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${a.done ? "border-primary bg-primary" : "border-input bg-card hover:border-ring"}`}
                              >
                                {a.done && <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 text-primary-foreground"><path d="M2.5 6l2.5 2.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                              </button>
                            )}
                            {editingActionId === a.id ? (
                              <div className="min-w-0 flex-1">
                                <Input type="text" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} aria-label="Action item description" size="lg" />
                                <Input type="text" value={editOwner} onChange={(e) => setEditOwner(e.target.value)} placeholder="Owner (optional)" aria-label="Action item owner" className="mt-2" />
                                <div className="mt-3 flex items-center gap-2">
                                  <Button size="sm" onClick={() => handleSaveAction(a.id)} loading={savingAction} disabled={!editDescription.trim()}>Save</Button>
                                  <Button size="sm" variant="outline" onClick={() => setEditingActionId(null)}>Cancel</Button>
                                </div>
                              </div>
                            ) : (
                              <div className="min-w-0 flex-1">
                                <p className={`text-ui leading-relaxed ${a.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{a.description}</p>
                                {a.ownerHint && <p className="mt-1.5 text-meta text-muted-foreground">Suggested owner: <span className="font-medium">{a.ownerHint}</span></p>}
                              </div>
                            )}
                            {editingActionId !== a.id && <Button variant="ghost" size="sm" onClick={() => startEditAction(a)} aria-label={`Edit action item: ${a.description}`} className="-mr-2 -mt-1 text-muted-foreground">Edit</Button>}
                          </li>
                        ))}
                      </ul>
                      <p className="mt-4 text-meta leading-relaxed text-muted-foreground">Action items are extracted from the transcript. Owners are suggestions, not assignments.</p>
                    </div>
                  )}
                </CardPanel>
              </section>
            )}

            {tab === "ask" && (
              <section id="panel-ask" role="tabpanel" aria-labelledby="tab-ask">
                <CardPanel className="p-5 sm:p-7">
                  <div className="mx-auto max-w-reading">
                    <div className="border-b border-border pb-6">
                      <h2 className="font-heading text-xl font-semibold text-foreground">Ask the meeting</h2>
                      <p className="mt-2 text-ui-sm leading-relaxed text-muted-foreground">The answer comes from this transcript only — nothing is invented.</p>
                      <form onSubmit={handleAsk} className="mt-4">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input ref={askInputRef} type="text" value={askQuestion} onChange={(e) => setAskQuestion(e.target.value)} placeholder="What was decided about the Q4 roadmap?" aria-label="Question about this meeting" disabled={askLoading} size="lg" className="h-11 flex-1 sm:h-10" />
                          <Button type="submit" loading={askLoading} disabled={!askQuestion.trim()} size="xl" className="sm:min-w-24">{askLoading ? "Asking…" : "Ask"}</Button>
                        </div>
                      </form>
                    </div>

                    {askError && <Alert variant="error" className="mt-4"><AlertDescription className="text-destructive-foreground">{askError}</AlertDescription></Alert>}

                    {askResult && (
                      <div className="mt-5">
                        <div className="border-l border-foreground py-1 pl-5">
                          <p className="mb-3 font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Answer</p>
                          <p className="whitespace-pre-wrap text-ui leading-[1.75] text-foreground">{askResult.answer}</p>
                          {!askResult.answered && <p className="mt-3 text-ui-sm text-muted-foreground">The transcript does not contain this information.</p>}
                        </div>
                        {askResult.citations.length > 0 && (
                          <div className="mt-5">
                            <h3 className="text-ui-sm font-semibold text-foreground">Citations</h3>
                            <p className="mt-1 text-meta text-muted-foreground">Select a citation to jump to its place in the transcript.</p>
                            <ul className="mt-3 border-t border-border">
                              {askResult.citations.map((c, i) => {
                                const cited = transcript.find((s) => s.id === c.segmentId);
                                return (
                                  <li key={i} className="border-b border-border">
                                    <button type="button" onClick={() => jumpToSegment(c.segmentId)} className="group flex w-full items-start gap-3 py-4 text-left text-ui-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                                      {cited && <span className="mt-0.5 shrink-0 font-mono text-meta tabular-nums text-foreground">{formatTime(cited.startTimeSeconds)}</span>}
                                      <span className="line-clamp-2 leading-relaxed">“{c.textSnippet}”</span>
                                      <span className="ms-auto mt-1 shrink-0 text-meta text-muted-foreground group-hover:text-foreground">View →</span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </CardPanel>
              </section>
            )}
          </div>
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}>
        <AlertDialogPopup bottomStickOnMobile={false} className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this meeting?</AlertDialogTitle>
            <AlertDialogDescription className="leading-relaxed">“{meeting.title}” and its audio, transcript, summary, and action items will be permanently deleted. This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <div className="px-6 pb-5">
              <Alert variant="error">
                <AlertDescription className="text-destructive-foreground">{deleteError}</AlertDescription>
              </Alert>
            </div>
          )}
          <AlertDialogFooter>
            <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</Button>
            <Button variant="destructive" onClick={handleDelete} loading={deleting}>{deleting ? "Deleting…" : "Delete meeting"}</Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
    </div>
  );

}

function PanelEmpty({ title, description }: { title: string; description: string }) {
  return (
    <div className="py-10 text-center">
      <p className="text-ui font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-2 max-w-sm text-ui-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}

function statusAnnouncement(status: string) {
  if (status === "completed") return "Ready";
  if (status === "awaiting_upload") return "Waiting for upload";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function DownloadIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2v8M4.5 6.5 8 10l3.5-3.5M3 11.5v1a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function ChevronDownIcon() {
  return <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 opacity-60"><path d="M2.5 4.5 6 8l3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function TrashIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 4.5h10M6 4.5V3a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v1.5M4.5 4.5v8a1 1 0 0 0 1 1h5a1 1 0 0 0 1-1v-8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function InfoIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.25" /><path d="M8 7v4M8 4.5v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
function ErrorIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.25" /><path d="M8 4.5v4.5M8 11.5v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
function ProcessingIcon() {
  return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" className="size-5 animate-spin"><circle cx="9" cy="9" r="6.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" /><path d="M15.5 9A6.5 6.5 0 0 0 9 2.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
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
