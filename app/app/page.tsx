// ─── Dashboard — list of user's meetings with search ─────────────────────────

"use client";

import { useAuth } from "@clerk/nextjs";
import Link from "next/link";
import { useEffect, useState, useCallback, useRef } from "react";

import { AppState } from "@/components/AppState";
import { FirstRunGuide } from "@/components/FirstRunGuide";
import { StatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardPanel } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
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
    return <StateFrame><AppState variant="loading" title="Loading your meetings" description="Getting your meeting archive ready." /></StateFrame>;
  }

  if (!isSignedIn) {
    return (
      <StateFrame>
        <AppState title="Sign in to view your meetings" description="Your transcripts, summaries, and action items are private to your account.">
          <Button render={<Link href="/sign-in" />} size="lg">Sign in</Button>
        </AppState>
      </StateFrame>
    );
  }

  const showNewMeeting = loading || meetingsError || meetings.length > 0 || searchResults !== null;

  return (
    <div className="mx-auto max-w-app px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-meta font-medium uppercase tracking-[0.14em] text-muted-foreground">Your workspace</p>
          <h1 className="mt-2 font-heading text-[2rem] font-semibold leading-none tracking-[-0.035em] text-foreground sm:text-[2.5rem]">Meetings</h1>
          <p className="mt-3 text-ui leading-relaxed text-muted-foreground">Every conversation, decision, and next step in one searchable place.</p>
        </div>
        {showNewMeeting && (
          <Button render={<Link href="/app/upload" />} size="xl" className="self-start sm:self-auto">
            <PlusIcon />
            New meeting
          </Button>
        )}
      </header>

      <Card className="mt-7 rounded-xl shadow-none">
        <CardPanel className="p-2">
          <div className="relative">
            <Input
              ref={searchInputRef}
              id="meeting-search"
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchInput(e.target.value)}
              placeholder="Search summaries, decisions, and transcripts…"
              aria-label="Search your meetings"
              className="h-12 border-transparent bg-secondary/45 shadow-none before:hidden hover:bg-secondary/65 sm:h-11 [&_input]:px-11"
              size="lg"
            />
            <span className="pointer-events-none absolute inset-y-0 left-0 z-2 flex items-center pl-4 text-muted-foreground"><SearchIcon /></span>
            {(searchQuery || searchResults) && (
              <Button variant="ghost" size="icon" onClick={clearSearch} className="absolute right-1.5 top-1/2 z-2 -translate-y-1/2 text-muted-foreground" aria-label="Clear search">
                <CloseIcon />
              </Button>
            )}
          </div>
        </CardPanel>
      </Card>

      <div className="mt-6">
        {searchResults !== null && (
          <section aria-label="Search results">
            {searchError ? (
              <RequestError message="Search failed. Check your connection and try again." onRetry={() => void doSearch(searchQuery)} />
            ) : (
              <>
                <p className="mb-4 min-h-5 text-ui-sm text-muted-foreground" aria-live="polite">
                  {searching ? "Searching your archive…" : searchResults.length === 0 ? "" : `${searchResults.length} passage${searchResults.length === 1 ? "" : "s"} in ${new Set(searchResults.map((r) => r.meetingId)).size} meeting${new Set(searchResults.map((r) => r.meetingId)).size === 1 ? "" : "s"}`}
                </p>
                {searchResults.length > 0 && !searching ? (
                  <ul className="space-y-4">
                    {groupByMeeting(searchResults).map((group) => (
                      <li key={group.meeting.meetingId}>
                        <Card className="overflow-hidden rounded-xl shadow-xs/5">
                          <div className="flex items-center gap-3 border-b border-border bg-secondary/25 px-4 py-4 sm:px-5">
                            <MeetingIcon />
                            <div className="min-w-0 flex-1">
                              <Link href={`/app/meetings/${group.meeting.meetingId}`} className="block truncate text-ui font-semibold text-foreground no-underline hover:underline">{group.meeting.meetingTitle}</Link>
                              <p className="mt-1 text-meta text-muted-foreground tabular-nums">{formatDate(group.meeting.meetingCreatedAt)}</p>
                            </div>
                            <StatusBadge status={group.meeting.meetingStatus} />
                          </div>
                          <ul className="divide-y divide-border">
                            {group.hits.map((r, i) => (
                              <li key={r.segmentId ?? `${r.meetingId}-summary-${i}`}>
                                <Link
                                  href={r.segmentId ? `/app/meetings/${r.meetingId}?segment=${r.segmentId}` : `/app/meetings/${r.meetingId}`}
                                  className="group flex items-start gap-3 px-4 py-4 no-underline transition-colors hover:bg-secondary/35 sm:px-5"
                                >
                                  <span className="mt-0.5 shrink-0 rounded-md bg-secondary px-2 py-1 font-mono text-meta font-medium tabular-nums text-muted-foreground group-hover:bg-accent group-hover:text-foreground">
                                    {r.matchTime !== null ? formatTime(r.matchTime) : r.segmentId ? "Text" : "Summary"}
                                  </span>
                                  <p className="min-w-0 flex-1 text-ui-sm leading-relaxed text-muted-foreground line-clamp-2">
                                    {r.speakerLabel && <span className="font-medium text-foreground">{r.speakerLabel}: </span>}
                                    {r.snippet}
                                  </p>
                                  <ChevronIcon />
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </Card>
                      </li>
                    ))}
                  </ul>
                ) : !searching ? <NoResults query={searchQuery} onClear={clearSearch} /> : null}
              </>
            )}
          </section>
        )}

        {searchResults === null && (
          <>
            {loading ? (
              <AppState variant="loading" title="Loading your meetings" description="This should only take a moment." />
            ) : meetingsError ? (
              <RequestError message="Couldn’t load your meetings. Check your connection and try again." onRetry={() => void fetchMeetings()} />
            ) : meetings.length === 0 ? (
              <FirstRunGuide userId={userId ?? "current"} />
            ) : (
              <section aria-labelledby="recent-meetings-heading">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 id="recent-meetings-heading" className="text-ui-sm font-semibold text-foreground">Recent meetings</h2>
                  <span className="text-meta text-muted-foreground">{meetings.length} total</span>
                </div>
                <Card className="overflow-hidden rounded-xl shadow-xs/5">
                  <ul className="divide-y divide-border">
                    {meetings.map((m) => (
                      <li key={m.id}>
                        <Link href={`/app/meetings/${m.id}`} className="group flex items-center gap-3 px-4 py-4 no-underline transition-colors hover:bg-secondary/35 sm:gap-4 sm:px-5 sm:py-5">
                          <MeetingIcon />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-ui font-semibold text-foreground">{m.title}</p>
                            <p className="mt-1.5 truncate text-meta text-muted-foreground tabular-nums">
                              {m.createdAt ? formatDate(m.createdAt) : ""}
                              {m.audioDurationSeconds ? ` · ${formatDuration(m.audioDurationSeconds)}` : ""}
                              {m.sourceType === "paste" ? " · Pasted transcript" : " · Audio recording"}
                            </p>
                          </div>
                          <StatusBadge status={m.status} />
                          <ChevronIcon />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StateFrame({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-12">{children}</div>;
}

function RequestError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <Alert variant="error" className="px-4 py-4">
      <AlertTitle className="text-destructive-foreground">Something went wrong</AlertTitle>
      <AlertDescription className="text-destructive-foreground">{message}</AlertDescription>
      <Button variant="destructive-outline" size="sm" onClick={onRetry} className="mt-2 w-fit">Try again</Button>
    </Alert>
  );
}

function NoResults({ query, onClear }: { query: string; onClear: () => void }) {
  return (
    <Empty className="rounded-2xl border border-border bg-card py-10 shadow-xs/5">
      <EmptyHeader>
        <EmptyMedia variant="icon"><SearchIcon /></EmptyMedia>
        <EmptyTitle>No matches for “{query.trim()}”</EmptyTitle>
        <EmptyDescription className="mt-2 max-w-sm leading-relaxed">Check the spelling, try fewer words, or use “quotes” for an exact phrase.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button variant="outline" onClick={onClear}>Clear search</Button></EmptyContent>
    </Empty>
  );
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return mins === 0 ? `${secs}s` : `${mins}m ${secs}s`;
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
function MeetingIcon() {
  return <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border/70 bg-secondary/55 text-muted-foreground max-sm:size-9"><svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-5"><rect x="3.5" y="3" width="13" height="14" rx="2" stroke="currentColor" strokeWidth="1.4" /><path d="M6.5 7h7M6.5 10h7M6.5 13h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" /></svg></span>;
}
function SearchIcon() {
  return <svg viewBox="0 0 18 18" fill="none" aria-hidden="true" className="size-[18px]"><path d="M8 13.5A5.5 5.5 0 1 0 8 2.5a5.5 5.5 0 0 0 0 11ZM15 15l-3.5-3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
function PlusIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
function CloseIcon() {
  return <svg viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3.5 3.5l7 7M10.5 3.5l-7 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;
}
function ChevronIcon() {
  return <svg viewBox="0 0 14 14" fill="none" aria-hidden="true" className="mt-1 size-3.5 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground max-sm:hidden"><path d="M4.5 3 9 7l-4.5 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
