// ─── Fake AI service — returns canned summary and action items for tests ────

import type { AIService, SummaryResult, AskResult } from "./types";

export class FakeAIService implements AIService {
  async summarize(
    transcript: string,
    customHeadings?: string[],
  ): Promise<SummaryResult> {
    const headings =
      customHeadings && customHeadings.length > 0
        ? customHeadings
        : ["Key Points", "Decisions", "Next Steps"];

    const result: SummaryResult = {
      headings: [],
      rawText: "",
      actionItems: [
        { description: "Build the data pipeline", ownerHint: "B" },
        {
          description: "Build the reporting dashboard",
          ownerHint: "A",
        },
        { description: "Send calendar invites for Friday sync", ownerHint: "A" },
      ],
    };

    for (const heading of headings) {
      switch (heading) {
        case "Key Points":
          result.headings.push({
            heading,
            content:
              "The team discussed finalizing the Q4 roadmap. The main priority is the data pipeline followed by the reporting dashboard.",
          });
          break;
        case "Decisions":
          result.headings.push({
            heading,
            content:
              "Decision: Focus on data pipeline first, then reporting dashboard. Ownership: B takes pipeline, A takes dashboard. Sync on Friday.",
          });
          break;
        case "Next Steps":
          result.headings.push({
            heading,
            content:
              "1. B to build data pipeline\n2. A to build reporting dashboard\n3. A to send calendar invites for Friday sync",
          });
          break;
        default:
          result.headings.push({
            heading,
            content: "No specific content for this heading.",
          });
      }
    }

    result.rawText = result.headings
      .map((h) => `## ${h.heading}\n${h.content}`)
      .join("\n\n");

    return result;
  }

  async ask(
    transcript: string,
    segments: Array<{ id: string; text: string; speakerLabel: string | null; startTimeSeconds: number }>,
    question: string,
  ): Promise<AskResult> {
    // If transcript doesn't mention anything relevant, say so
    const lowerQ = question.toLowerCase();
    const lowerTranscript = transcript.toLowerCase();

    if (!lowerTranscript.includes("pipeline") && lowerQ.includes("pipeline")) {
      return {
        answer: "The transcript does not contain information about the pipeline.",
        citations: [],
        answered: false,
      };
    }

    // Find segments matching the question
    const matching = segments.filter((s) =>
      lowerQ.split(" ").some((w) => w.length > 3 && s.text.toLowerCase().includes(w)),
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
      citations: matching.slice(0, 3).map((s) => ({
        segmentId: s.id,
        textSnippet: s.text.slice(0, 120),
      })),
      answered: true,
    };
  }
}
