"use client";

import { MeetingNextSteps } from "@/components/MeetingNextSteps";
import { CardPanel } from "@/components/ui/card";
import type { MeetingDetails, MeetingSummary } from "@/lib/meeting-payload";
import { formatGenerated, PanelEmpty } from "./shared";

export function SummaryPanel({
  meeting,
  summary,
  onAsk,
  onSearch,
  onActions,
}: {
  meeting: MeetingDetails;
  summary: MeetingSummary | null;
  onAsk: () => void;
  onSearch: () => void;
  onActions: () => void;
}) {
  return (
    <section id="panel-summary" role="tabpanel" aria-labelledby="tab-summary">
      <CardPanel className="p-5 sm:p-7">
        {summary ? (
          <>
            {meeting.status === "completed" && (
              <MeetingNextSteps
                meetingId={meeting.id}
                onAsk={onAsk}
                onSearch={onSearch}
                onActions={onActions}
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
  );
}
