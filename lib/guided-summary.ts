import { isSummaryLanguage } from "./summary-options";
import { findOwnedSummaryTemplate } from "./summary-templates";
import type { SummarizeOptions } from "./services/types";

export function transcriptForSummary(
  segments: Array<{
    speakerLabel: string | null;
    startTimeSeconds: number;
    text: string;
  }>,
): string {
  return segments
    .map(
      (segment) =>
        `[${segment.speakerLabel ?? "?"} ${formatTime(segment.startTimeSeconds)}] ${segment.text}`,
    )
    .join("\n");
}

export async function resolveSummaryOptions(
  meeting: {
    userId: string;
    privateNotes: string | null;
    summaryTemplateId: string | null;
    summaryLanguage: string;
  },
  segments: Array<{
    id: string;
    text: string;
    speakerLabel: string | null;
    startTimeSeconds: number;
  }>,
): Promise<SummarizeOptions> {
  let headings: string[] | undefined;
  if (meeting.summaryTemplateId) {
    const template = await findOwnedSummaryTemplate(
      meeting.summaryTemplateId,
      meeting.userId,
    );
    headings = template?.headings;
  }

  return {
    headings,
    privateNotes: meeting.privateNotes,
    outputLanguage: isSummaryLanguage(meeting.summaryLanguage)
      ? meeting.summaryLanguage
      : "match",
    segments: segments.map((segment) => ({
      id: segment.id,
      text: segment.text,
      speakerLabel: segment.speakerLabel,
      startTimeSeconds: segment.startTimeSeconds,
    })),
  };
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
