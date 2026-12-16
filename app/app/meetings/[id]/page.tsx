// ─── Meeting detail page — status, summary, transcript, actions, ask ────────

"use client";

import { useParams, useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";

import { AppState } from "@/components/AppState";
import { ActionsPanel } from "@/components/meeting/actions-panel";
import { AskPanel } from "@/components/meeting/ask-panel";
import {
  DeleteMeetingDialog,
  MeetingHeader,
} from "@/components/meeting/meeting-header";
import { MeetingStatus } from "@/components/meeting/meeting-status";
import { SummaryPanel } from "@/components/meeting/summary-panel";
import { TranscriptPanel } from "@/components/meeting/transcript-panel";
import { Badge } from "@/components/ui/badge";
import type {
  MeetingAction,
  MeetingApiPayload,
  MeetingAskResult,
} from "@/lib/meeting-payload";

type Tab = "summary" | "transcript" | "actions" | "ask";

const TABS: Array<{ key: Tab; label: string }> = [
  { key: "summary", label: "Summary" },
  { key: "transcript", label: "Transcript" },
];

export default function MeetingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [data, setData] = useState<MeetingApiPayload | null>(null);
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
  const [askResult, setAskResult] = useState<MeetingAskResult | null>(null);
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
      const json = (await res.json()) as MeetingApiPayload;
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

  const startEditAction = (action: MeetingAction) => {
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

  const handleAsk = async (e: FormEvent) => {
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

  const handleTabKeyDown = (event: KeyboardEvent, index: number) => {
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
  const openActions = actions.filter((a) => !a.done).length;
  const tabs: Array<{ key: Tab; label: string; count?: number }> = [
    ...TABS,
    { key: "actions", label: "Actions", count: openActions },
    { key: "ask", label: "Ask" },
  ];

  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-6 sm:px-6 sm:pt-8 lg:px-8">
      <div className="mx-auto max-w-reading">
        <MeetingHeader
          meeting={meeting}
          onBack={() => router.push("/app")}
          onExport={handleExport}
          onDelete={() => setConfirmDelete(true)}
        />

        <MeetingStatus
          meeting={meeting}
          jobs={jobs}
          retrying={retrying}
          onUpload={() => router.push("/app/upload")}
          onRetry={handleRetry}
        />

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
              <SummaryPanel
                meeting={meeting}
                summary={summary}
                transcript={transcript}
                onAsk={() => { setTab("ask"); window.setTimeout(() => askInputRef.current?.focus(), 0); }}
                onSearch={() => router.push("/app?focus=search")}
                onActions={() => setTab("actions")}
                onCitation={jumpToSegment}
                onUpdated={fetchData}
              />
            )}

            {tab === "transcript" && (
              <TranscriptPanel
                transcript={transcript}
                highlightedSegment={highlightedSegment}
              />
            )}

            {tab === "actions" && (
              <ActionsPanel
                actions={actions}
                transcript={transcript}
                openActions={openActions}
                editingActionId={editingActionId}
                editDescription={editDescription}
                editOwner={editOwner}
                savingAction={savingAction}
                onToggleAction={handleToggleAction}
                onEditAction={startEditAction}
                onEditDescriptionChange={setEditDescription}
                onEditOwnerChange={setEditOwner}
                onSaveAction={handleSaveAction}
                onCancelEdit={() => setEditingActionId(null)}
                onCitation={jumpToSegment}
              />
            )}

            {tab === "ask" && (
              <AskPanel
                inputRef={askInputRef}
                question={askQuestion}
                loading={askLoading}
                result={askResult}
                error={askError}
                transcript={transcript}
                onQuestionChange={setAskQuestion}
                onAsk={handleAsk}
                onCitation={jumpToSegment}
              />
            )}
          </div>
        )}
      </div>

      <DeleteMeetingDialog
        open={confirmDelete}
        deleting={deleting}
        meetingTitle={meeting.title}
        onOpenChange={(open) => { if (!deleting) setConfirmDelete(open); }}
        onCancel={() => setConfirmDelete(false)}
        onDelete={handleDelete}
      />
    </div>
  );
}

const TABS_KEYS = { summary: 0, transcript: 1, actions: 2, ask: 3 } as const;
