import { CardPanel } from "@/components/ui/card";
import type { TranscriptSegment } from "@/lib/meeting-payload";
import { formatTime, PanelEmpty } from "./shared";

export function TranscriptPanel({
  transcript,
  highlightedSegment,
}: {
  transcript: TranscriptSegment[];
  highlightedSegment: string | null;
}) {
  return (
    <section id="panel-transcript" role="tabpanel" aria-labelledby="tab-transcript" tabIndex={0}>
      <CardPanel className="p-5 sm:p-7">
        {transcript.length === 0 ? <PanelEmpty title="No transcript available" description="Transcript passages will appear here after transcription." /> : (
          <div className="mx-auto max-w-reading">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-ui-sm font-semibold text-foreground">Transcript</h2>
              <span className="text-meta text-muted-foreground">{transcript.length} passages</span>
            </div>
            <div className="divide-y divide-border/70">
              {transcript.map((seg, i) => {
                const label = seg.speakerLabel;
                const prevLabel = transcript[i - 1]?.speakerLabel ?? null;
                const showSpeaker = label !== null && label !== prevLabel;
                return (
                  <div key={seg.id} id={`seg-${seg.id}`} className={`-mx-3 flex gap-3 border-l-2 px-3 py-5 sm:gap-4 ${highlightedSegment === seg.id ? "border-primary bg-accent" : "border-transparent"}`}>
                    <span className="mt-1 w-11 shrink-0 font-mono text-meta tabular-nums text-muted-foreground">{formatTime(seg.startTimeSeconds)}</span>
                    <div className="min-w-0">
                      {showSpeaker && <p className="text-ui-sm font-semibold text-foreground">{label}</p>}
                      <p className={`text-ui leading-[1.75] text-foreground ${showSpeaker ? "mt-1.5" : ""}`}>{seg.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardPanel>
    </section>
  );
}
