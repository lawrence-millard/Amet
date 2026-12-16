// ─── Global action centre — follow-through across every meeting ─────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { AppState } from "@/components/AppState";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createRequestGate } from "@/lib/request-gate";

type StatusFilter = "open" | "done";

interface ActionItem {
  id: string;
  meetingId: string;
  description: string;
  ownerHint: string | null;
  done: boolean;
  segmentId: string | null;
  meetingTitle: string;
  meetingStatus: string;
  meetingCreatedAt: string;
}

interface ActionData {
  actions: ActionItem[];
  counts: { open: number; done: number };
  owners: string[];
  meetings: Array<{ id: string; title: string; status: string; createdAt: string }>;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasPreviousPage: boolean;
    hasNextPage: boolean;
  };
}

export default function ActionsPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const [status, setStatus] = useState<StatusFilter>("open");
  const [queryInput, setQueryInput] = useState("");
  const [query, setQuery] = useState("");
  const [owner, setOwner] = useState("");
  const [meetingId, setMeetingId] = useState("");
  const [page, setPage] = useState(1);
  const [refreshIndex, setRefreshIndex] = useState(0);
  const [data, setData] = useState<ActionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [pendingActionId, setPendingActionId] = useState<string | null>(null);
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState("");
  const [editOwner, setEditOwner] = useState("");
  const requestGate = useRef(createRequestGate());

  const fetchActions = useCallback(async () => {
    const request = requestGate.current.begin();
    setLoading(true);
    setLoadError(false);
    const params = new URLSearchParams({ status, page: String(page) });
    if (query) params.set("q", query);
    if (owner) params.set("owner", owner);
    if (meetingId) params.set("meetingId", meetingId);

    try {
      const response = await fetch(`/api/actions?${params}`);
      if (!response.ok) throw new Error("Failed to load actions");
      const json = await response.json();
      if (!requestGate.current.isCurrent(request)) return;
      setData(json);
      if (json.pagination.page !== page) setPage(json.pagination.page);
    } catch {
      if (requestGate.current.isCurrent(request)) setLoadError(true);
    } finally {
      if (requestGate.current.isCurrent(request)) setLoading(false);
    }
  }, [meetingId, owner, page, query, status]);

  useEffect(() => {
    if (isLoaded && isSignedIn) void fetchActions();
  }, [fetchActions, isLoaded, isSignedIn, refreshIndex]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setQuery(queryInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [queryInput]);

  useEffect(() => () => {
    requestGate.current.begin();
  }, []);

  const selectStatus = (next: StatusFilter) => {
    setStatus(next);
    setPage(1);
    setEditingActionId(null);
    setMutationError(null);
  };

  const clearFilters = () => {
    setQueryInput("");
    setQuery("");
    setOwner("");
    setMeetingId("");
    setPage(1);
  };

  const handleToggle = async (action: ActionItem) => {
    setPendingActionId(action.id);
    setMutationError(null);
    try {
      const response = await fetch(`/api/meetings/${action.meetingId}/actions/${action.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: !action.done }),
      });
      if (!response.ok) throw new Error("Toggle failed");
      setRefreshIndex((current) => current + 1);
    } catch {
      setMutationError("Could not update that action. Check your connection and try again.");
    } finally {
      setPendingActionId(null);
    }
  };

  const startEdit = (action: ActionItem) => {
    setEditingActionId(action.id);
    setEditDescription(action.description);
    setEditOwner(action.ownerHint ?? "");
    setMutationError(null);
  };

  const handleSave = async (action: ActionItem) => {
    if (!editDescription.trim()) return;
    setPendingActionId(action.id);
    setMutationError(null);
    try {
      const response = await fetch(`/api/meetings/${action.meetingId}/actions/${action.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: editDescription.trim(), ownerHint: editOwner.trim() }),
      });
      if (!response.ok) throw new Error("Save failed");
      setEditingActionId(null);
      setRefreshIndex((current) => current + 1);
    } catch {
      setMutationError("Could not save those changes. Your edits are still here; try again.");
    } finally {
      setPendingActionId(null);
    }
  };

  if (!isLoaded) {
    return <StateFrame><AppState variant="loading" title="Loading your actions" description="Getting your follow-through ready." /></StateFrame>;
  }

  if (!isSignedIn) {
    return (
      <StateFrame>
        <AppState title="Sign in to view your actions" description="Action items from your meetings are private to your account.">
          <Button render={<Link href="/sign-in" />} size="lg">Sign in</Button>
        </AppState>
      </StateFrame>
    );
  }

  const filtersActive = Boolean(query || owner || meetingId);
  const groups = data ? groupByMeeting(data.actions) : [];

  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <header className="border-b border-border pb-7">
        <h1 className="font-heading text-[3rem] leading-none tracking-[-0.045em] text-foreground sm:text-[3.5rem]">Actions</h1>
        <p className="mt-4 max-w-lg text-ui leading-relaxed text-muted-foreground">Every next step from your meetings, with a link back to the conversation.</p>
      </header>

      <section aria-label="Action filters" className="mt-6">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_14rem_12rem] md:items-end">
          <label className="block text-meta font-medium text-muted-foreground">
            Search actions or meetings
            <Input
              type="search"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
              placeholder="e.g. Send the proposal"
              className="mt-2 rounded-sm"
              size="lg"
              maxLength={200}
            />
          </label>
          <label className="block text-meta font-medium text-muted-foreground">
            Meeting
            <select value={meetingId} onChange={(event) => { setMeetingId(event.target.value); setPage(1); }} className="mt-2 h-9.5 w-full rounded-sm border border-input bg-background px-2.5 text-ui-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8.5">
              <option value="">All meetings</option>
              {data?.meetings.map((meeting) => <option key={meeting.id} value={meeting.id}>{meeting.title}</option>)}
            </select>
          </label>
          <label className="block text-meta font-medium text-muted-foreground">
            Suggested owner
            <select value={owner} onChange={(event) => { setOwner(event.target.value); setPage(1); }} className="mt-2 h-9.5 w-full rounded-sm border border-input bg-background px-2.5 text-ui-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-8.5">
              <option value="">All owners</option>
              {data?.owners.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
        </div>
        {filtersActive && <Button variant="ghost" size="sm" onClick={clearFilters} className="mt-3 -ml-2">Clear filters</Button>}
      </section>

      <div className="mt-6 flex items-end justify-between gap-4 border-b border-border">
        <div role="tablist" aria-label="Action status" className="flex gap-5">
          <StatusTab label="Open" count={data?.counts.open} selected={status === "open"} onClick={() => selectStatus("open")} />
          <StatusTab label="Completed" count={data?.counts.done} selected={status === "done"} onClick={() => selectStatus("done")} />
        </div>
        {data && !loading && <p className="pb-3 font-mono text-meta text-muted-foreground tabular-nums">{data.pagination.total} {status === "open" ? "open" : "completed"}</p>}
      </div>

      {mutationError && <Alert variant="error" className="mt-5" role="alert"><AlertDescription>{mutationError}</AlertDescription></Alert>}

      <div className="mt-6">
        {loading ? (
          <AppState variant="loading" title={data ? "Updating your actions" : "Loading your actions"} description="Gathering action items from your meetings." />
        ) : loadError ? (
          <AppState variant="error" title="Could not load actions" description="Check your connection and try again.">
            <Button onClick={() => void fetchActions()}>Try again</Button>
          </AppState>
        ) : data && data.actions.length === 0 ? (
          <EmptyActions status={status} filtersActive={filtersActive} total={data.counts.open + data.counts.done} onClear={clearFilters} onSwitch={() => selectStatus(status === "open" ? "done" : "open")} />
        ) : data ? (
          <>
            <div className="space-y-9">
              {groups.map((group) => (
                <section key={group.meetingId} aria-labelledby={`meeting-${group.meetingId}`}>
                  <div className="flex flex-wrap items-end justify-between gap-3 border-b border-foreground pb-3">
                    <div className="min-w-0">
                      <Link id={`meeting-${group.meetingId}`} href={`/app/meetings/${group.meetingId}`} className="font-heading text-h2 text-foreground no-underline hover:underline">{group.meetingTitle}</Link>
                      <p className="mt-1 font-mono text-meta text-muted-foreground tabular-nums">{formatDate(group.meetingCreatedAt)}</p>
                    </div>
                    <StatusBadge status={group.meetingStatus} />
                  </div>
                  <ul>
                    {group.actions.map((action) => (
                      <li key={action.id} className="border-b border-border py-4">
                        {editingActionId === action.id ? (
                          <div className="sm:pl-8">
                            <Input value={editDescription} onChange={(event) => setEditDescription(event.target.value)} aria-label="Action item description" size="lg" disabled={pendingActionId === action.id} />
                            <Input value={editOwner} onChange={(event) => setEditOwner(event.target.value)} aria-label="Suggested action owner" placeholder="Suggested owner (optional)" className="mt-2" disabled={pendingActionId === action.id} />
                            <div className="mt-3 flex gap-2">
                              <Button size="sm" loading={pendingActionId === action.id} disabled={!editDescription.trim()} onClick={() => void handleSave(action)}>Save</Button>
                              <Button size="sm" variant="outline" disabled={pendingActionId === action.id} onClick={() => setEditingActionId(null)}>Cancel</Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start gap-3">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={action.done}
                              aria-label={action.done ? `Mark as not done: ${action.description}` : `Mark as done: ${action.description}`}
                              disabled={pendingActionId !== null}
                              onClick={() => void handleToggle(action)}
                              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 ${action.done ? "border-primary bg-primary" : "border-input bg-card hover:border-ring"}`}
                            >
                              {action.done && <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className="size-3 text-primary-foreground"><path d="M2.5 6l2.5 2.5L9.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                            </button>
                            <div className="min-w-0 flex-1">
                              <p className={`text-ui leading-relaxed ${action.done ? "text-muted-foreground line-through" : "text-foreground"}`}>{action.description}</p>
                              <p className="mt-1.5 text-meta text-muted-foreground">Suggested owner: <span className="font-medium">{action.ownerHint || "Unassigned"}</span></p>
                              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-meta">
                                <Link href={`/app/meetings/${action.meetingId}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">View meeting</Link>
                                {action.segmentId && <Link href={`/app/meetings/${action.meetingId}?segment=${action.segmentId}`} className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Source passage</Link>}
                              </div>
                            </div>
                            <Button variant="ghost" size="sm" disabled={pendingActionId !== null} onClick={() => startEdit(action)} aria-label={`Edit action item: ${action.description}`} className="-mr-2 -mt-1 text-muted-foreground">Edit</Button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            {data.pagination.totalPages > 1 && (
              <nav aria-label="Action pages" className="mt-7 flex items-center justify-between border-t border-border pt-5">
                <Button variant="outline" size="sm" disabled={!data.pagination.hasPreviousPage} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</Button>
                <p className="font-mono text-meta text-muted-foreground tabular-nums">Page {data.pagination.page} of {data.pagination.totalPages}</p>
                <Button variant="outline" size="sm" disabled={!data.pagination.hasNextPage} onClick={() => setPage((current) => current + 1)}>Next</Button>
              </nav>
            )}
            <p className="mt-5 text-meta leading-relaxed text-muted-foreground">Actions and owner hints come from meeting transcripts. Owners are suggestions, not assignments.</p>
          </>
        ) : null}
      </div>
    </div>
  );
}

function StateFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-app px-4 py-10 sm:px-6 lg:px-8">{children}</div>;
}

function StatusTab({ label, count, selected, onClick }: { label: string; count?: number; selected: boolean; onClick: () => void }) {
  return (
    <button type="button" role="tab" aria-selected={selected} onClick={onClick} className={`border-b-2 px-0 pb-3 text-ui-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${selected ? "border-foreground font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
      {label}{typeof count === "number" ? ` ${count}` : ""}
    </button>
  );
}

function EmptyActions({ status, filtersActive, total, onClear, onSwitch }: { status: StatusFilter; filtersActive: boolean; total: number; onClear: () => void; onSwitch: () => void }) {
  if (filtersActive) {
    return <AppState title="No actions match these filters" description="Try a different search, meeting, or suggested owner."><Button variant="outline" onClick={onClear}>Clear filters</Button></AppState>;
  }
  if (total === 0) {
    return <AppState title="No actions yet" description="Action items extracted from your meetings will appear here."><Button render={<Link href="/app/upload" />}>New meeting</Button></AppState>;
  }
  return <AppState title={status === "open" ? "No open actions" : "No completed actions"} description={status === "open" ? "Everything is completed. Completed actions are still available." : "Complete an action and it will appear here."}><Button variant="outline" onClick={onSwitch}>{status === "open" ? "View completed" : "View open"}</Button></AppState>;
}

function groupByMeeting(actions: ActionItem[]) {
  const groups = new Map<string, ActionItem & { actions: ActionItem[] }>();
  for (const action of actions) {
    const existing = groups.get(action.meetingId);
    if (existing) existing.actions.push(action);
    else groups.set(action.meetingId, { ...action, actions: [action] });
  }
  return Array.from(groups.values());
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}
