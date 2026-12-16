// ─── OpenRouter AI service for summaries via free models ────────────────────

import type {
  AIService,
  SummaryResult,
  SummaryHeadings,
  ActionItem,
  AskResult,
} from "./types";
import {
  normalizeForMatch,
  validateCitations,
  type Citation,
} from "./citations";
import { requestOpenRouter } from "./openrouter";

const DEFAULT_HEADINGS = ["Key Points", "Decisions", "Next Steps"];
const NOT_FOUND_ANSWER =
  "The transcript does not contain an answer to this question.";

interface AIOutput {
  headings: SummaryHeadings[];
  actionItems: ActionItem[];
}

interface AskOutput {
  answer: string;
  citations: Citation[];
  answered: boolean;
}

export class OpenRouterAIService implements AIService {
  async summarize(
    transcript: string,
    customHeadings?: string[],
  ): Promise<SummaryResult> {
    const headings = customHeadings?.length ? customHeadings : DEFAULT_HEADINGS;
    const headingList = headings.join(", ");

    const system = `You are a meticulous meeting assistant. Given a meeting transcript, produce a structured summary.

Ground every statement in the transcript. Never invent facts, names, numbers, or decisions.

Produce one object per heading, in this order: ${headingList}.

- "Key Points": the most important things actually said — facts, updates, concerns, numbers as stated.
- "Decisions": only decisions the meeting explicitly made (phrasing like "we decided", "let's go with", "we agreed", a clear final call). Never turn discussion, a suggestion, or an open question into a decision. If the transcript records no explicit decision, use exactly: "No decisions were recorded in this meeting."
- "Next Steps": the summary must end in actions. List each commitment made in the transcript as a short, concrete, actionable statement (for example "Priya to update the pricing page by Friday"), naming who does it when the transcript makes that clear. If the transcript contains no commitments, use exactly: "No next steps were captured."

Action items: extract only actions someone committed to or was asked to do in the transcript, one entry per distinct action, phrased as a concrete task. "ownerHint" is the name of the owner when the transcript makes it clear who owns the action; otherwise null. Never guess an owner.

Respond with ONLY valid JSON (no markdown, no code fences, no other text). The JSON object must have exactly two keys:

1. "headings": an array of objects, each with "heading" (string) and "content" (string).
2. "actionItems": an array of objects, each with "description" (string) and "ownerHint" (string | null).

Keep each heading's content to 1-4 short sentences. When a fallback phrase is specified above ("No decisions were recorded in this meeting." / "No next steps were captured."), use it verbatim instead of writing content.`;

    const result = await requestOpenRouter<SummaryResult>({
      title: "Amet Meeting Summaries",
      system,
      userMessage: `Meeting transcript:\n\n${transcript}`,
      temperature: 0.3,
      parse: parseSummaryOutput,
    });
    const normTranscript = normalizeForMatch(transcript);
    result.actionItems = result.actionItems.map((action) => ({
      ...action,
      ownerHint:
        action.ownerHint && ownerIsTraceable(action.ownerHint, normTranscript)
          ? action.ownerHint
          : null,
    }));
    return result;
  }

  async ask(
    transcript: string,
    segments: Array<{
      id: string;
      text: string;
      speakerLabel: string | null;
      startTimeSeconds: number;
    }>,
    question: string,
  ): Promise<AskResult> {
    const segmentsJson = segments.map((segment) => ({
      id: segment.id,
      speaker: segment.speakerLabel ?? "Unknown",
      time: formatTime(segment.startTimeSeconds),
      text: segment.text,
    }));

    const system = `You are a meticulous meeting assistant. Answer the user's question using ONLY the provided transcript segments.

If the transcript contains the answer:
- set "answered" to true,
- write "answer" grounded in the transcript, without adding anything the transcript does not say,
- cite the segments that support it. Each citation's "textSnippet" must be a verbatim excerpt of that segment's "text" (at most 120 characters) — never paraphrase a quote and never invent one.

If the transcript does not contain the answer, or not enough of it to answer confidently:
- set "answered" to false,
- leave "citations" empty,
- make "answer" one plain sentence saying the transcript does not contain the answer.

Never guess, and never fill gaps with assumptions.

Respond with ONLY valid JSON (no markdown, no code fences, no other text). The JSON object must have exactly three keys:

1. "answer" (string): your grounded answer, or the plain not-found sentence.
2. "citations" (array of { segmentId: string, textSnippet: string }): the segments that support your answer.
3. "answered" (boolean): true only if the transcript contains the answer.`;

    const result = await requestOpenRouter<AskOutput>({
      title: "Amet Meeting Q&A",
      system,
      userMessage: `Question: ${question}\n\nTranscript segments:\n${JSON.stringify(segmentsJson, null, 2)}`,
      temperature: 0.2,
      parse: parseAskOutput,
    });
    return validateAskResult(result, segments);
  }
}

function ownerIsTraceable(ownerHint: string, normTranscript: string): boolean {
  const words = normalizeForMatch(ownerHint)
    .split(" ")
    .filter((word) => word.length > 1);
  if (words.length === 0) return false;
  return words.every((word) => normTranscript.includes(word));
}

function validateAskResult(
  result: AskOutput,
  segments: Array<{ id: string; text: string }>,
): AskOutput {
  const citations = validateCitations(result.citations, segments);

  if (!result.answered) {
    return { ...result, citations: [] };
  }

  if (citations.length === 0) {
    return {
      ...result,
      answer: NOT_FOUND_ANSWER,
      citations: [],
      answered: false,
    };
  }

  return { ...result, citations };
}

function parseAskOutput(output: unknown): AskOutput {
  if (!output || typeof output !== "object") {
    throw new Error("Missing Q&A object in AI response");
  }
  const parsed = output as Partial<AskOutput>;
  if (typeof parsed.answer !== "string") {
    throw new Error("Missing answer string in AI response");
  }
  const citations = Array.isArray(parsed.citations)
    ? parsed.citations.filter(isCitation)
    : [];
  return {
    answer: parsed.answer,
    citations,
    answered: typeof parsed.answered === "boolean" ? parsed.answered : true,
  };
}

function isCitation(value: unknown): value is Citation {
  return (
    Boolean(value) &&
    typeof value === "object" &&
    typeof (value as Record<string, unknown>).segmentId === "string" &&
    typeof (value as Record<string, unknown>).textSnippet === "string"
  );
}

function parseSummaryOutput(output: unknown): SummaryResult {
  if (!output || typeof output !== "object") {
    throw new Error("Missing summary object in AI response");
  }
  const parsed = output as Partial<AIOutput>;
  if (!Array.isArray(parsed.headings)) {
    throw new Error("Missing headings array in AI response");
  }
  if (!Array.isArray(parsed.actionItems)) {
    throw new Error("Missing actionItems array in AI response");
  }

  for (const heading of parsed.headings) {
    if (
      typeof heading.heading !== "string" ||
      typeof heading.content !== "string"
    ) {
      throw new Error("Invalid heading structure in AI response");
    }
  }

  for (const action of parsed.actionItems) {
    if (typeof action.description !== "string") {
      throw new Error("Invalid action item structure in AI response");
    }
  }

  return {
    headings: parsed.headings,
    rawText: parsed.headings
      .map((heading) => `## ${heading.heading}\n${heading.content}`)
      .join("\n\n"),
    actionItems: parsed.actionItems.map((action) => ({
      description: action.description,
      ownerHint: typeof action.ownerHint === "string" ? action.ownerHint : null,
    })),
  };
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export { resolveOpenRouterTimeoutMs } from "./openrouter";
