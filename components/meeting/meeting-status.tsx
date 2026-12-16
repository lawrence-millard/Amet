"use client";

import type { MeetingDetails, MeetingJob } from "@/lib/meeting-payload";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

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

export function MeetingStatus({
  meeting,
  jobs,
  retrying,
  onUpload,
  onRetry,
}: {
  meeting: MeetingDetails;
  jobs: MeetingJob[];
  retrying: boolean;
  onUpload: () => void;
  onRetry: () => void;
}) {
  const isProcessing =
    meeting.status === "uploaded" || meeting.status === "processing";
  const isFailed = meeting.status === "failed";
  const sortedJobs = [...jobs].sort(
    (a, b) => (JOB_ORDER[a.jobType] ?? 9) - (JOB_ORDER[b.jobType] ?? 9),
  );

  return (
    <>
      {meeting.status === "awaiting_upload" && (
        <Alert variant="info" className="mt-7 px-4 py-4">
          <InfoIcon />
          <AlertTitle>Waiting for the audio upload</AlertTitle>
          <AlertDescription className="leading-relaxed">
            The audio upload did not finish, so processing has not started. Nothing is lost — start again from New meeting and pick the same recording, or delete this meeting if you no longer need it.
            <Button variant="outline" size="sm" onClick={onUpload} className="mt-1 w-fit">Upload the recording again</Button>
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
            <Button variant="destructive-outline" size="sm" onClick={onRetry} loading={retrying} className="mt-1 w-fit">{retrying ? "Retrying…" : "Retry processing"}</Button>
          </AlertDescription>
        </Alert>
      )}
    </>
  );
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
