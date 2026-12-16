"use client";

import type { Citation } from "@/lib/services/citations";
import type { TranscriptSegment } from "@/lib/meeting-payload";
import { formatTime } from "./shared";

export function SourceReceipt({
  citation,
  segment,
  onCitation,
}: {
  citation: Citation;
  segment: TranscriptSegment | undefined;
  onCitation: (segmentId: string) => void;
}) {
  if (!segment) return null;
  const time = formatTime(segment.startTimeSeconds);
  return (
    <button
      type="button"
      onClick={() => onCitation(citation.segmentId)}
      title={`“${citation.textSnippet}”`}
      aria-label={`View source passage at ${time}`}
      className="inline-flex w-fit items-center gap-1 rounded-sm border border-border px-2 py-1 font-mono text-meta text-muted-foreground outline-none transition-colors hover:border-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span aria-hidden="true">↳</span>
      <span className="tabular-nums">{time}</span>
      <span>Source</span>
    </button>
  );
}
