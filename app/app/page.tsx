// ─── Dashboard — list of user's meetings with search ─────────────────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState, useCallback, useRef } from "react";

import { AppState } from "@/components/AppState";
import { StatusBadge } from "@/components/StatusBadge";
import { createRequestGate } from "@/lib/request-gate";

interface Meeting {
  id: string;
  title: string;
  sourceType: string;
  audioDurationSeconds: number | null;
  language: string;
  status: string;
  createdAt: string;
}

interface SearchResult {
  meetingId: string;
  meetingTitle: string;
  meetingStatus: string;
  meetingCreatedAt: string;
  segmentId: string | null;
  matchTime: number | null;
  speakerLabel: string | null;
  snippet: string;
}

interface ResultGroup {
  meeting: SearchResult;
  hits: SearchResult[];
}

export default function DashboardPage() {
  const { isLoaded, isSignedIn } = useAuth();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [meetingsError, setMeetingsError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchGate = useRef(createRequestGate());

  const fetchMeetings = useCallback(async () => {
    setLoading(true);
    setMeetingsError(false);
    try {
      const res = await fetch("/api/meetings");
      if (!res.ok) throw new Error("Failed to load meetings");
      const data = await res.json();
      setMeetings(data.meetings ?? []);
    } catch {
      setMeetingsError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isLoaded && isSignedIn) fetchMeetings();
  }, [isLoaded, isSignedIn, fetchMeetings]);

  useEffect(() => {
    const gate = searchGate.current;
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      gate.begin();
    };
  }, []);

  const doSearch = useCallback(async (q: string) => {
    const request = searchGate.current.begin();
    if (!q.trim()) {
      setSearchResults(null);
      setSearchError(false);
      setSearching(false);
      return;
    }
    setSearching(true);
    setSearchError(false);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`);
      if (!res.ok) throw new Error("Search failed");
      const data = await res.json();
      if (!searchGate.current.isCurrent(request)) return;
      setSearchResults(data.results ?? []);
    } catch {
      if (!searchGate.current.isCurrent(request)) return;
      setSearchResults([]);
      setSearchError(true);
    } finally {
      if (searchGate.current.isCurrent(request)) setSearching(false);
    }
  }, []);

  const handleSearchInput = (value: string) => {
    setSearchQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchGate.current.begin();
    setSearchError(false);
    if (!value.trim()) {
      setSearchResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimer.current = setTimeout(() => doSearch(value), 300);
  };

  const clearSearch = () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchGate.current.begin();
    setSearchQuery("");
    setSearchResults(null);
    setSearchError(false);
    setSearching(false);
  };

  if (!isLoaded) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
        <AppState
          variant="loading"
          title="Loading your meetings"
          description="Getting your meeting archive ready."
        />
      </div>
    );
  }

  if (!isSignedIn) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-10 sm:py-12">
        <AppState
          title="Sign in to view your meetings"
          description="Your transcripts, summaries, and action items are private to your account."
        >
          <Link
            href="/sign-in"
            className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-ui font-medium text-accent-on no-underline transition-colors hover:bg-accent-strong"
          >
            Sign in
          </Link>
        </AppState>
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

      {/* Search bar */}
      <div className="relative mt-5">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
            className="text-ink-3"
          >
            <path
              d="M7 12.5A5.5 5.5 0 1 0 7 1.5a5.5 5.5 0 0 0 0 11ZM14 14l-3.5-3.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Search your meetings…"
          className="h-11 w-full rounded-lg border border-line-strong bg-surface pl-10 pr-10 text-ui text-ink placeholder:text-ink-3 transition-colors duration-150 ease-out-soft hover:border-ink-3/50 focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15"
        />
        {(searchQuery || searchResults) && (
          <button
            onClick={clearSearch}
            className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-ink-3 transition-colors duration-150 ease-out-soft hover:text-ink cursor-pointer"
            aria-label="Clear search"
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
              <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        )}
      </div>

      <div className="mt-6">
        {/* Search results */}
        {searchResults !== null && (
          <div>
            {searchError ? (
              <RequestError
                message="Search failed. Check your connection and try again."
                onRetry={() => void doSearch(searchQuery)}
              />
            ) : (
              <>
            <p className="mb-4 text-ui-sm text-ink-2" aria-live="polite">
              {searching
                ? "Searching…"
                : searchResults.length === 0
                  ? ""
                  : `${searchResults.length} passage${searchResults.length === 1 ? "" : "s"} in ${new Set(searchResults.map((r) => r.meetingId)).size} meeting${new Set(searchResults.map((r) => r.meetingId)).size === 1 ? "" : "s"}`}
            </p>
            {searchResults.length > 0 && !searching ? (
              <ul className="space-y-4">
                {groupByMeeting(searchResults).map((group) => (
                  <li key={group.meeting.meetingId}>
                    <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-card">
                      <div className="flex items-center gap-3 border-b border-line px-5 py-3.5">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/app/meetings/${group.meeting.meetingId}`}
                            className="block truncate text-ui font-medium text-ink transition-colors duration-150 ease-out-soft hover:text-accent"
                          >
                            {group.meeting.meetingTitle}
                          </Link>
                          <p className="mt-0.5 text-meta text-ink-3 tabular-nums">
                            {new Date(group.meeting.meetingCreatedAt).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        <StatusBadge status={group.meeting.meetingStatus} />
                      </div>
                      <ul className="divide-y divide-line/70">
                        {group.hits.map((r, i) => (
                          <li key={r.segmentId ?? `${r.meetingId}-summary-${i}`}>
                            <Link
                              href={
                                r.segmentId
                                  ? `/app/meetings/${r.meetingId}?segment=${r.segmentId}`
                                  : `/app/meetings/${r.meetingId}`
                              }
                              className="group flex items-start gap-3 px-5 py-3.5 no-underline transition-colors duration-150 ease-out-soft hover:bg-surface-2/60"
                            >
                              {r.matchTime !== null ? (
                                <span className="mt-0.5 shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-meta font-medium tabular-nums text-ink-2 group-hover:bg-accent-soft group-hover:text-accent">
                                  {formatTime(r.matchTime)}
                                </span>
                              ) : (
                                <span className="mt-0.5 shrink-0 rounded-sm bg-surface-2 px-1.5 py-0.5 text-meta font-medium text-ink-2 group-hover:bg-accent-soft group-hover:text-accent">
                                  {r.segmentId ? "Transcript" : "Summary"}
                                </span>
                              )}
                              <p className="min-w-0 flex-1 text-ui-sm leading-relaxed text-ink-2 line-clamp-2">
                                {r.speakerLabel && (
                                  <span className="font-medium text-ink">
                                    {r.speakerLabel}:{" "}
                                  </span>
                                )}
                                {r.snippet}
                              </p>
                              <svg
                                className="mt-1 shrink-0 text-line-strong transition-colors duration-150 ease-out-soft group-hover:text-ink-3"
                                width="12"
                                height="12"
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
                    </div>
                  </li>
                ))}
              </ul>
            ) : !searching ? (
              <NoResults query={searchQuery} onClear={clearSearch} />
            ) : null}
              </>
            )}
          </div>
        )}

        {/* Normal meeting list (no search) */}
        {searchResults === null && (
          <>
            {loading ? (
              <AppState
                variant="loading"
                title="Loading your meetings"
                description="This should only take a moment."
              />
            ) : meetingsError ? (
              <RequestError
                message="Couldn’t load your meetings. Check your connection and try again."
                onRetry={() => void fetchMeetings()}
              />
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
          </>
        )}
      </div>
    </div>
  );
}

function RequestError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-danger/20 bg-danger-soft px-5 py-4"
    >
      <p className="text-ui text-danger">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex h-9 items-center rounded-md border border-danger/30 bg-surface px-4 text-ui font-medium text-danger transition-colors duration-150 ease-out-soft hover:bg-danger-soft cursor-pointer"
      >
        Try again
      </button>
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

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function groupByMeeting(results: SearchResult[]): ResultGroup[] {
  const groups: ResultGroup[] = [];
  const byId = new Map<string, ResultGroup>();
  for (const r of results) {
    let group = byId.get(r.meetingId);
    if (!group) {
      group = { meeting: r, hits: [] };
      byId.set(r.meetingId, group);
      groups.push(group);
    }
    group.hits.push(r);
  }
  return groups;
}

function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-6 py-12 text-center shadow-card">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-ink-3">
        <svg
          width="20"
          height="20"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 12.5A5.5 5.5 0 1 0 7 1.5a5.5 5.5 0 0 0 0 11ZM14 14l-3.5-3.5" />
        </svg>
      </div>
      <h2 className="mt-4 text-h3 font-semibold text-ink">
        No matches for &ldquo;{query.trim()}&rdquo;
      </h2>
      <ul className="mx-auto mt-3 max-w-sm list-disc space-y-1 text-left text-ui-sm leading-relaxed text-ink-2">
        <li>Check the spelling, or try a different word.</li>
        <li>Fewer words find more — one or two work best.</li>
        <li>
          Use <span className="font-medium text-ink">&ldquo;quotes&rdquo;</span>{" "}
          for an exact phrase.
        </li>
      </ul>
      <button
        onClick={onClear}
        className="mt-5 inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-4 text-ui font-medium text-ink-2 transition-colors duration-150 ease-out-soft hover:bg-surface-2 hover:text-ink cursor-pointer"
      >
        Clear search
      </button>
    </div>
  );
}
