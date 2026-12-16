"use client";

import { MeetingNextSteps } from "@/components/MeetingNextSteps";
import { CardPanel } from "@/components/ui/card";
import type {
  MeetingDetails,
  MeetingSummary,
  TranscriptSegment,
} from "@/lib/meeting-payload";
import { isCitedSummarySection } from "@/lib/summary-sections";
import { GuidedSummaryPanel } from "./guided-summary-panel";
import { formatGenerated, PanelEmpty } from "./shared";
import { SourceReceipt } from "./source-receipt";

export function SummaryPanel({
  meeting,
  summary,
  transcript,
  onAsk,
  onSearch,
  onActions,
  onCitation,
  onUpdated,
}: {
  meeting: MeetingDetails;
  summary: MeetingSummary | null;
  transcript: TranscriptSegment[];
  onAsk: () => void;
  onSearch: () => void;
  onActions: () => void;
  onCitation: (segmentId: string) => void;
  onUpdated: () => Promise<void>;
}) {
  const hasLegacySections = summary?.headings.some(
    (section) => !isCitedSummarySection(section),
  );

  return (
    <section id="panel-summary" role="tabpanel" aria-labelledby="tab-summary">
      <CardPanel className="p-5 sm:p-7">
        <GuidedSummaryPanel meeting={meeting} onUpdated={onUpdated} />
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
              {summary.headings.map((section, index) => (
                <section key={`${section.heading}-${index}`} className={index === 0 ? "" : "mt-7 border-t border-border/70 pt-7"}>
                  <h2 className="font-heading text-xl font-semibold tracking-[-0.02em] text-foreground">{section.heading}</h2>
                  {isCitedSummarySection(section) ? (
                    <div className="mt-3 space-y-4">
                      {section.claims.map((claim, claimIndex) => (
                        <div key={claimIndex}>
                          <p className="whitespace-pre-wrap text-ui leading-[1.75] text-muted-foreground">{claim.text}</p>
                          {claim.citations.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              {claim.citations.map((citation, citationIndex) => (
                                <SourceReceipt
                                  key={`${citation.segmentId}-${citationIndex}`}
                                  citation={citation}
                                  segment={transcript.find((segment) => segment.id === citation.segmentId)}
                                  onCitation={onCitation}
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 whitespace-pre-wrap text-ui leading-[1.75] text-muted-foreground">{section.content}</p>
                  )}
                </section>
              ))}
              {hasLegacySections && (
                <p className="mt-6 border-l-2 border-warning pl-3 text-ui-sm leading-relaxed text-muted-foreground">
                  Receipts unavailable — regenerate to add sources. This earlier summary has not been given invented citations.
                </p>
              )}
              <p className="mt-6 text-meta leading-relaxed text-muted-foreground">
                Source passages show where generated claims came from; review them for context and accuracy.
              </p>
              {summary.generatedAt && (
                <p className="mt-5 border-t border-border pt-5 text-meta leading-relaxed text-muted-foreground">
                  Summary generated {formatGenerated(summary.generatedAt)} — generated from the transcript, with private guidance used only for selection and emphasis.
                </p>
              )}
            </article>
          </>
        ) : <PanelEmpty title="No summary available" description="A summary will appear here when processing completes." />}
      </CardPanel>
    </section>
  );
}
