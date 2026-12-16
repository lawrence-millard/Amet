// ─── Deterministic cited fake AI for credential-free local development ───────

import type {
  AIService,
  SummaryResult,
  AskResult,
  SummarizeOptions,
  ActionItem,
} from "./types";
import { DEFAULT_SUMMARY_HEADINGS, summaryLanguageLabel } from "../summary-options";
import { summaryRawText, type SummaryClaim } from "../summary-sections";

export class FakeAIService implements AIService {
  async summarize(
    transcript: string,
    options: SummarizeOptions = {},
  ): Promise<SummaryResult> {
    const headings = options.headings?.length
      ? [...options.headings]
      : [...DEFAULT_SUMMARY_HEADINGS];
    const segments = options.segments ?? [];
    if (segments.length === 0) {
      throw new Error("Fake cited summary generation requires transcript segments");
    }

    const selected = selectGuidedSegment(segments, options.privateNotes);
    const roadmapFixture = segments.some((segment) =>
      segment.text.includes("Q4 roadmap"),
    );
    const outputLanguage = options.outputLanguage ?? "match";
    const prefix = outputLanguage === "match"
      ? ""
      : `${summaryLanguageLabel(outputLanguage)} (local fake): `;
    const cite = (segment: (typeof segments)[number]) => [{
      segmentId: segment.id,
      textSnippet: segment.text.slice(0, 180),
    }];
    const claim = (text: string, segment = selected): SummaryClaim => ({
      text: `${prefix}${text}`,
      citations: cite(segment),
    });

    const result: SummaryResult = {
      headings: [],
      rawText: "",
      actionItems: [],
      outputLanguage,
    };

    for (const heading of headings) {
      if (!roadmapFixture || options.privateNotes?.trim()) {
        if (heading === "Decisions" && !/agreed|decided|we decided|let's go with/i.test(selected.text)) {
          result.headings.push({
            heading,
            claims: [{ text: `${prefix}No decisions were recorded in this meeting.`, citations: [] }],
          });
        } else if (heading === "Next Steps" && !/I will|I'll|owns|can you/i.test(selected.text)) {
          result.headings.push({
            heading,
            claims: [{ text: `${prefix}No next steps were captured.`, citations: [] }],
          });
        } else {
          result.headings.push({
            heading,
            claims: [claim(selected.text.slice(0, 320))],
          });
        }
        continue;
      }

      switch (heading) {
        case "Key Points":
          result.headings.push({
            heading,
            claims: [
              {
                text: `${prefix}The team discussed finalizing the Q4 roadmap. The main priority is the data pipeline followed by the reporting dashboard.`,
                citations: [cite(segments[0])[0], cite(segments[1])[0]],
              },
            ],
          });
          break;
        case "Decisions":
          result.headings.push({
            heading,
            claims: [
              claim(
                "Decision: Focus on data pipeline first, then reporting dashboard. Ownership: B takes pipeline, A takes dashboard. Sync on Friday.",
                segments[1],
              ),
            ],
          });
          break;
        case "Next Steps":
          result.headings.push({
            heading,
            claims: [
              claim(
                "1. B to build data pipeline\n2. A to build reporting dashboard\n3. A to send calendar invites for Friday sync",
                segments[4],
              ),
            ],
          });
          break;
        default:
          result.headings.push({
            heading,
            claims: [claim(selected.text.slice(0, 320))],
          });
      }
    }

    if (roadmapFixture && !options.privateNotes?.trim()) {
      const receipt = segments[4];
      result.actionItems = [
        { description: "Build the data pipeline", ownerHint: "B", segmentId: receipt.id },
        { description: "Build the reporting dashboard", ownerHint: "A", segmentId: receipt.id },
        { description: "Send calendar invites for Friday sync", ownerHint: "A", segmentId: receipt.id },
      ];
    } else if (/I will|I'll|owns|can you/i.test(selected.text)) {
      result.actionItems = [{
        description: selected.text.slice(0, 240),
        ownerHint: null,
        segmentId: selected.id,
      } satisfies ActionItem];
    }

    result.rawText = summaryRawText(result.headings);
    return result;
  }

  async ask(
    transcript: string,
    segments: Array<{ id: string; text: string; speakerLabel: string | null; startTimeSeconds: number }>,
    question: string,
  ): Promise<AskResult> {
    const lowerQ = question.toLowerCase();
    const lowerTranscript = transcript.toLowerCase();

    if (!lowerTranscript.includes("pipeline") && lowerQ.includes("pipeline")) {
      return {
        answer: "The transcript does not contain information about the pipeline.",
        citations: [],
        answered: false,
      };
    }

    const matching = segments.filter((segment) =>
      lowerQ.split(" ").some((word) => word.length > 3 && segment.text.toLowerCase().includes(word)),
    );

    if (matching.length === 0) {
      return {
        answer: "I could not find information about that in the transcript.",
        citations: [],
        answered: false,
      };
    }

    return {
      answer: `Based on the transcript, the team discussed ${question}. The main points were related to the Q4 roadmap and data pipeline work.`,
      citations: matching.slice(0, 3).map((segment) => ({
        segmentId: segment.id,
        textSnippet: segment.text.slice(0, 120),
      })),
      answered: true,
    };
  }
}

function selectGuidedSegment<
  T extends { text: string },
>(segments: T[], privateNotes?: string | null): T {
  const words = (privateNotes ?? "")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 3);
  if (words.length === 0) return segments[0];
  return [...segments].sort((a, b) => guidanceScore(b.text, words) - guidanceScore(a.text, words))[0];
}

function guidanceScore(text: string, words: string[]): number {
  const lower = text.toLowerCase();
  return words.reduce((score, word) => score + (lower.includes(word) ? 1 : 0), 0);
}
