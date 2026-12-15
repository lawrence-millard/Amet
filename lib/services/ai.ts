// ─── OpenRouter AI service for summaries via free models ────────────────────
//
// Uses OpenRouter's OpenAI-compatible chat completions API. Picks from a
// fallback list of free models, validates JSON output against a schema,
// retries once on parse failure, and handles 429 with backoff.

import { timeoutWithinBudget } from "./budget";
import type { AIService, SummaryResult, SummaryHeadings, ActionItem, AskResult } from "./types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_TIMEOUT_MS = 45_000;

const FALLBACK_MODELS = [
  process.env.OPENROUTER_MODEL,
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "z-ai/glm-5.3:free",
  "google/gemma-4-31b-it:free",
].filter(Boolean) as string[];

const DEFAULT_HEADINGS = ["Key Points", "Decisions", "Next Steps"];

/** Plain answer used when an "answered" response cannot be backed by any
 * verifiable citation — fail closed rather than risk an invented answer. */
const NOT_FOUND_ANSWER =
  "The transcript does not contain an answer to this question.";

/** Lowercase, strip punctuation/curly quotes, collapse whitespace so a quoted
 * snippet can be matched against segment text despite light reformatting.
 * Unicode-aware: letters (including non-Latin scripts), combining marks, and
 * digits are preserved so verbatim quotes in e.g. Japanese still match. */
function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{M}\p{N}'"\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Check a citation snippet is actually (approximately) a quote of the segment
 * it cites. Accepts a normalized substring, or ≥80% of the snippet's words
 * appearing in the segment, which still rejects invented passages while
 * tolerating mid-sentence trims.
 */
function quoteAppearsInSegment(snippet: string, segmentText: string): boolean {
  const normSnippet = normalizeForMatch(snippet);
  const normSegment = normalizeForMatch(segmentText);
  if (!normSnippet) return false;
  if (normSegment.includes(normSnippet)) return true;
  const words = normSnippet.split(" ").filter(Boolean);
  if (words.length === 0) return false;
  const matches = words.filter((w) => normSegment.includes(w)).length;
  return matches / words.length >= 0.8;
}

/** An owner hint is kept only when every meaningful word of it appears in the
 * transcript — a named speaker or attendee, not a guessed attribution. */
function ownerIsTraceable(ownerHint: string, normTranscript: string): boolean {
  const words = normalizeForMatch(ownerHint)
    .split(" ")
    .filter((w) => w.length > 1);
  if (words.length === 0) return false;
  return words.every((w) => normTranscript.includes(w));
}

interface AIOutput {
  headings: SummaryHeadings[];
  actionItems: ActionItem[];
}

interface AskOutput {
  answer: string;
  citations: Array<{ segmentId: string; textSnippet: string }>;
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

    const userMessage = `Meeting transcript:\n\n${transcript}`;

    // Try each model in the fallback list until one works
    let lastError: Error | null = null;

    for (const model of FALLBACK_MODELS) {
      try {
        const result = await tryModel(model, system, userMessage);
        // Drop owner hints that cannot be traced back to the transcript
        const normTranscript = normalizeForMatch(transcript);
        result.actionItems = result.actionItems.map((a) => ({
          ...a,
          ownerHint:
            a.ownerHint && ownerIsTraceable(a.ownerHint, normTranscript)
              ? a.ownerHint
              : null,
        }));
        return result;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        // If it's a 429 (rate limit), wait and try next
        if (
          lastError.message.includes("429") ||
          lastError.message.includes("rate")
        ) {
          await new Promise((r) => setTimeout(r, 3000));
        }
        // Continue to next model
      }
    }

    throw lastError ?? new Error("All OpenRouter models failed");
  }

  async ask(
    transcript: string,
    segments: Array<{ id: string; text: string; speakerLabel: string | null; startTimeSeconds: number }>,
    question: string,
  ): Promise<AskResult> {
    const segmentsJson = segments.map((s) => ({
      id: s.id,
      speaker: s.speakerLabel ?? "Unknown",
      time: formatTime(s.startTimeSeconds),
      text: s.text,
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

    const userMessage = `Question: ${question}\n\nTranscript segments:\n${JSON.stringify(segmentsJson, null, 2)}`;

    let lastError: Error | null = null;

    for (const model of FALLBACK_MODELS) {
      try {
        const result = await tryAskModel(model, system, userMessage);
        return validateAskResult(result, segments);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));
        if (
          lastError.message.includes("429") ||
          lastError.message.includes("rate")
        ) {
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }

    throw lastError ?? new Error("All OpenRouter models failed");
  }
}

/**
 * Enforce the Q&A quality bar on a model response:
 * - citations must reference real segments with a snippet that is actually a
 *   quote of that segment's text (drops invented or misattributed quotes);
 * - an "answered" response with no surviving citation fails closed to the
 *   plain not-found answer, so nothing is presented as fact without support;
 * - an unanswered response carries no citations.
 */
function validateAskResult(
  result: AskOutput,
  segments: Array<{ id: string; text: string }>,
): AskOutput {
  const textById = new Map(segments.map((s) => [s.id, s.text]));

  const citations = result.citations.filter((c) => {
    const segmentText = textById.get(c.segmentId);
    return (
      segmentText !== undefined &&
      quoteAppearsInSegment(c.textSnippet, segmentText)
    );
  });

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

export function resolveOpenRouterTimeoutMs(): number {
  const configured = Number(process.env.OPENROUTER_TIMEOUT_MS);
  const capped = Math.min(
    Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
  );
  return timeoutWithinBudget(capped);
}

async function fetchWithTimeout(model: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(OPENROUTER_URL, {
      ...init,
      signal: AbortSignal.timeout(resolveOpenRouterTimeoutMs()),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw new Error(`OpenRouter request timed out (${model})`);
    }
    throw error;
  }
}

async function tryAskModel(
  model: string,
  system: string,
  userMessage: string,
): Promise<AskOutput> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": "https://amet.local",
    "X-Title": "Amet Meeting Q&A",
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetchWithTimeout(model, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMessage },
        ],
        max_tokens: 2048,
        temperature: 0.2,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `OpenRouter ${res.status} (${model}): ${body.slice(0, 300)}`,
      );
    }

    const data = (await res.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error(`OpenRouter empty response (${model})`);

    let cleanRaw = raw.trim();
    if (cleanRaw.startsWith("```")) {
      const parts = cleanRaw.split("```");
      cleanRaw = parts.length >= 2 ? parts[1].replace(/^json\s*/i, "").trim() : cleanRaw;
    }

    try {
      const parsed = JSON.parse(cleanRaw) as AskOutput;

      if (typeof parsed.answer !== "string") {
        throw new Error("Missing answer string in AI response");
      }
      if (!Array.isArray(parsed.citations)) {
        parsed.citations = [];
      }
      // Validate each citation has the correct shape
      parsed.citations = parsed.citations.filter(
        (c: unknown) =>
          c &&
          typeof c === "object" &&
          typeof (c as Record<string, unknown>).segmentId === "string" &&
          typeof (c as Record<string, unknown>).textSnippet === "string",
      );
      if (typeof parsed.answered !== "boolean") {
        parsed.answered = true;
      }

      return parsed;
    } catch (parseErr) {
      if (attempt === 0) continue;
      throw new Error(
        `OpenRouter JSON parse error (${model}): ${
          parseErr instanceof Error ? parseErr.message : String(parseErr)
        }`,
      );
    }
  }

  throw new Error(`OpenRouter ${model}: JSON validation failed after retry`);
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

async function tryModel(
  model: string,
  system: string,
  userMessage: string,
): Promise<SummaryResult> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
    "HTTP-Referer": "https://amet.local",
    "X-Title": "Amet Meeting Summaries",
  };

  // Try up to 2 times (initial + 1 retry on JSON parse failure)
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetchWithTimeout(model, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userMessage },
        ],
        max_tokens: 2048,
        temperature: 0.3,
      }),
    });

    if (!res.ok) {
      const body = await res.text().catch(() => "");
      throw new Error(
        `OpenRouter ${res.status} (${model}): ${body.slice(0, 300)}`,
      );
    }

    const data = (await res.json()) as {
      choices: Array<{ message: { content: string } }>;
    };

    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error(`OpenRouter empty response (${model})`);

    let cleanRaw = raw.trim();
    if (cleanRaw.startsWith("```")) {
      const parts = cleanRaw.split("```");
      cleanRaw = parts.length >= 2 ? parts[1].replace(/^json\s*/i, "").trim() : cleanRaw;
    }

    try {
      const parsed = JSON.parse(cleanRaw) as AIOutput;

      if (!Array.isArray(parsed.headings)) {
        throw new Error("Missing headings array in AI response");
      }
      if (!Array.isArray(parsed.actionItems)) {
        throw new Error("Missing actionItems array in AI response");
      }

      for (const h of parsed.headings) {
        if (typeof h.heading !== "string" || typeof h.content !== "string") {
          throw new Error("Invalid heading structure in AI response");
        }
      }

      for (const a of parsed.actionItems) {
        if (typeof a.description !== "string") {
          throw new Error("Invalid action item structure in AI response");
        }
      }

      const rawText = parsed.headings
        .map((h) => `## ${h.heading}\n${h.content}`)
        .join("\n\n");

      return {
        headings: parsed.headings,
        rawText,
        actionItems: parsed.actionItems.map((a) => ({
          description: a.description,
          ownerHint: typeof a.ownerHint === "string" ? a.ownerHint : null,
        })),
      };
    } catch (parseErr) {
      if (attempt === 0) continue;
      throw new Error(
        `OpenRouter JSON parse error (${model}): ${
          parseErr instanceof Error ? parseErr.message : String(parseErr)
        }`,
      );
    }
  }

  throw new Error(`OpenRouter ${model}: JSON validation failed after retry`);
}
