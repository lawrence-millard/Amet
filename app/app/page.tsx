// ─── Dashboard — list of user's meetings with search ─────────────────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState, useCallback, useRef } from "react";

import { AppState } from "@/components/AppState";
import { FirstRunGuide } from "@/components/FirstRunGuide";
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
  const { isLoaded, isSignedIn, userId } = useAuth();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [searchResults, setSearchResults] = useState<SearchResult[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [meetingsError, setMeetingsError] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchGate = useRef(createRequestGate());
  const searchInputRef = useRef<HTMLInputElement>(null);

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
    if (!isLoaded || !isSignedIn) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("focus") !== "search") return;
    searchInputRef.current?.focus();
    window.history.replaceState(null, "", window.location.pathname);
  }, [isLoaded, isSignedIn]);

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
            className="inline-flex h-10 items-center rounded-md bg-primary px-5 text-ui font-medium text-primary-foreground no-underline transition-colors hover:bg-primary/90"
          >
            Sign in
          </Link>
        </AppState>
      </div>
    );
  }

  return (
    <div
      className={`mx-auto px-6 py-10 sm:py-12 ${
        !loading && !meetingsError && meetings.length === 0 && searchResults === null
          ? "max-w-app"
          : "max-w-2xl"
      }`}
    >
      <div className="flex items-center justify-between">
        <h1 className="text-h1 font-semibold tracking-tight text-foreground">
          Meetings
        </h1>
        {(loading || meetingsError || meetings.length > 0 || searchResults !== null) && (
          <Link
            href="/app/upload"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-4 text-ui font-medium text-primary-foreground no-underline transition-colors duration-150 ease-out-soft hover:bg-primary/90"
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
        )}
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
            className="text-muted-foreground"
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
          ref={searchInputRef}
          id="meeting-search"
          type="search"
          value={searchQuery}
          onChange={(e) => handleSearchInput(e.target.value)}
          placeholder="Search your meetings…"
          className="h-11 w-full rounded-lg border border-input bg-card pl-10 pr-10 text-ui text-foreground placeholder:text-muted-foreground/72 transition-colors duration-150 ease-out-soft hover:border-ring/60 focus:border-ring focus:outline-none focus:ring-[3px] focus:ring-ring/24"
        />
        {(searchQuery || searchResults) && (
          <button
            onClick={clearSearch}
            className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-muted-foreground transition-colors duration-150 ease-out-soft hover:text-foreground cursor-pointer"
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
            <p className="mb-4 text-ui-sm text-muted-foreground" aria-live="polite">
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
                    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
                      <div className="flex items-center gap-3 border-b border-border px-5 py-3.5">
                        <div className="min-w-0 flex-1">
                          <Link
                            href={`/app/meetings/${group.meeting.meetingId}`}
                            className="block truncate text-ui font-medium text-foreground transition-colors duration-150 ease-out-soft hover:text-foreground"
                          >
                            {group.meeting.meetingTitle}
                          </Link>
                          <p className="mt-0.5 text-meta text-muted-foreground tabular-nums">
                            {new Date(group.meeting.meetingCreatedAt).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                        <StatusBadge status={group.meeting.meetingStatus} />
                      </div>
                      <ul className="divide-y divide-border">
                        {group.hits.map((r, i) => (
                          <li key={r.segmentId ?? `${r.meetingId}-summary-${i}`}>
                            <Link
                              href={
                                r.segmentId
                                  ? `/app/meetings/${r.meetingId}?segment=${r.segmentId}`
                                  : `/app/meetings/${r.meetingId}`
                              }
                              className="group flex items-start gap-3 px-5 py-3.5 no-underline transition-colors duration-150 ease-out-soft hover:bg-muted"
                            >
                              {r.matchTime !== null ? (
                                <span className="mt-0.5 shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-meta font-medium tabular-nums text-muted-foreground group-hover:bg-accent group-hover:text-foreground">
                                  {formatTime(r.matchTime)}
                                </span>
                              ) : (
                                <span className="mt-0.5 shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-meta font-medium text-muted-foreground group-hover:bg-accent group-hover:text-foreground">
                                  {r.segmentId ? "Transcript" : "Summary"}
                                </span>
                              )}
                              <p className="min-w-0 flex-1 text-ui-sm leading-relaxed text-muted-foreground line-clamp-2">
                                {r.speakerLabel && (
                                  <span className="font-medium text-foreground">
                                    {r.speakerLabel}:{" "}
                                  </span>
                                )}
                                {r.snippet}
                              </p>
                              <svg
                                className="mt-1 shrink-0 text-muted-foreground/50 transition-colors duration-150 ease-out-soft group-hover:text-muted-foreground"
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
              <FirstRunGuide userId={userId ?? "current"} />
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card shadow-card">
                {meetings.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/app/meetings/${m.id}`}
                      className="group flex items-center gap-4 px-5 py-4 no-underline transition-colors duration-150 ease-out-soft hover:bg-muted"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-ui font-medium text-foreground">
                          {m.title}
                        </p>
                        <p className="mt-0.5 text-meta text-muted-foreground tabular-nums">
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
                        className="shrink-0 text-muted-foreground/50 transition-colors duration-150 ease-out-soft group-hover:text-muted-foreground"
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
      className="rounded-lg border border-destructive/32 bg-destructive/8 px-5 py-4"
    >
      <p className="text-ui text-destructive-foreground">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 inline-flex h-9 items-center rounded-md border border-destructive/32 bg-card px-4 text-ui font-medium text-destructive-foreground transition-colors duration-150 ease-out-soft hover:bg-destructive/8 cursor-pointer"
      >
        Try again
      </button>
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
    <div className="rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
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
      <h2 className="mt-4 text-h3 font-semibold text-foreground">
        No matches for &ldquo;{query.trim()}&rdquo;
      </h2>
      <ul className="mx-auto mt-3 max-w-sm list-disc space-y-1 text-left text-ui-sm leading-relaxed text-muted-foreground">
        <li>Check the spelling, or try a different word.</li>
        <li>Fewer words find more — one or two work best.</li>
        <li>
          Use <span className="font-medium text-foreground">&ldquo;quotes&rdquo;</span>{" "}
          for an exact phrase.
        </li>
      </ul>
      <button
        onClick={onClear}
        className="mt-5 inline-flex h-9 items-center rounded-md border border-input bg-card px-4 text-ui font-medium text-muted-foreground transition-colors duration-150 ease-out-soft hover:bg-accent hover:text-foreground cursor-pointer"
      >
        Clear search
      </button>
    </div>
  );
}
