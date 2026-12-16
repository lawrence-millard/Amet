"use client";

import type { FormEvent, RefObject } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CardPanel } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type {
  MeetingAskResult,
  TranscriptSegment,
} from "@/lib/meeting-payload";
import { formatTime } from "./shared";

export function AskPanel({
  inputRef,
  question,
  loading,
  result,
  error,
  transcript,
  onQuestionChange,
  onAsk,
  onCitation,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  question: string;
  loading: boolean;
  result: MeetingAskResult | null;
  error: string | null;
  transcript: TranscriptSegment[];
  onQuestionChange: (value: string) => void;
  onAsk: (event: FormEvent) => void;
  onCitation: (segmentId: string) => void;
}) {
  return (
    <section id="panel-ask" role="tabpanel" aria-labelledby="tab-ask">
      <CardPanel className="p-5 sm:p-7">
        <div className="mx-auto max-w-reading">
          <div className="border-b border-border pb-6">
            <h2 className="font-heading text-xl font-semibold text-foreground">Ask the meeting</h2>
            <p className="mt-2 text-ui-sm leading-relaxed text-muted-foreground">The answer comes from this transcript only — nothing is invented.</p>
            <form onSubmit={onAsk} className="mt-4">
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input ref={inputRef} type="text" value={question} onChange={(e) => onQuestionChange(e.target.value)} placeholder="What was decided about the Q4 roadmap?" aria-label="Question about this meeting" disabled={loading} size="lg" className="h-11 flex-1 sm:h-10" />
                <Button type="submit" loading={loading} disabled={!question.trim()} size="xl" className="sm:min-w-24">{loading ? "Asking…" : "Ask"}</Button>
              </div>
            </form>
          </div>

          {error && <Alert variant="error" className="mt-4"><AlertDescription className="text-destructive-foreground">{error}</AlertDescription></Alert>}

          {result && (
            <div className="mt-5">
              <div className="border-l border-foreground py-1 pl-5">
                <p className="mb-3 font-mono text-meta uppercase tracking-[0.12em] text-muted-foreground">Answer</p>
                <p className="whitespace-pre-wrap text-ui leading-[1.75] text-foreground">{result.answer}</p>
                {!result.answered && <p className="mt-3 text-ui-sm text-muted-foreground">The transcript does not contain this information.</p>}
              </div>
              {result.citations.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-ui-sm font-semibold text-foreground">Citations</h3>
                  <p className="mt-1 text-meta text-muted-foreground">Select a citation to jump to its place in the transcript.</p>
                  <ul className="mt-3 border-t border-border">
                    {result.citations.map((c, i) => {
                      const cited = transcript.find((s) => s.id === c.segmentId);
                      return (
                        <li key={i} className="border-b border-border">
                          <button type="button" onClick={() => onCitation(c.segmentId)} className="group flex w-full items-start gap-3 py-4 text-left text-ui-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                            {cited && <span className="mt-0.5 shrink-0 font-mono text-meta tabular-nums text-foreground">{formatTime(cited.startTimeSeconds)}</span>}
                            <span className="line-clamp-2 leading-relaxed">“{c.textSnippet}”</span>
                            <span className="ms-auto mt-1 shrink-0 text-meta text-muted-foreground group-hover:text-foreground">View →</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </CardPanel>
    </section>
  );
}
