// ─── OpenRouter AI service for summaries via free models ────────────────────
//
// Uses OpenRouter's OpenAI-compatible chat completions API. Picks from a
// fallback list of free models, validates JSON output against a schema,
// retries once on parse failure, and handles 429 with backoff.

import type { AIService, SummaryResult, SummaryHeadings, ActionItem, AskResult } from "./types";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

const FALLBACK_MODELS = [
  process.env.OPENROUTER_MODEL,
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "z-ai/glm-5.3:free",
  "google/gemma-4-31b-it:free",
].filter(Boolean) as string[];

const DEFAULT_HEADINGS = ["Key Points", "Decisions", "Next Steps"];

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

    const system = `You are a meeting assistant. Given a transcript, produce a structured summary.

Respond with ONLY valid JSON (no markdown, no code fences, no other text). The JSON object must have exactly two keys:

1. "headings": an array of objects, each with "heading" (string) and "content" (string). One for each: ${headingList}.
2. "actionItems": an array of objects, each with "description" (string) and "ownerHint" (string | null).

Keep each heading's content to 1-3 short sentences. Extract only concrete action items. If no owner is mentioned, ownerHint must be null.`;

    const userMessage = `Meeting transcript:\n\n${transcript}`;

    // Try each model in the fallback list until one works
    let lastError: Error | null = null;

    for (const model of FALLBACK_MODELS) {
      try {
        const result = await tryModel(model, system, userMessage);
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

    const system = `You are a meeting assistant. Answer the user's question using ONLY information found in the provided transcript segments. 

If the transcript does not contain enough information to answer the question, set "answered" to false and provide a brief explanation in "answer".

If you can answer, cite the specific segment IDs that support your answer. Each citation must include the segmentId and a short text snippet (at most 120 characters) from that segment.

Respond with ONLY valid JSON (no markdown, no code fences, no other text). The JSON object must have exactly three keys:

1. "answer" (string): your answer, grounded in the transcript.
2. "citations" (array of { segmentId: string, textSnippet: string }): the segments that support your answer.
3. "answered" (boolean): true if the transcript contains the answer, false otherwise.

Never invent facts. If the answer is not in the transcript, say so.`;

    const userMessage = `Question: ${question}\n\nTranscript segments:\n${JSON.stringify(segmentsJson, null, 2)}`;

    let lastError: Error | null = null;

    for (const model of FALLBACK_MODELS) {
      try {
        const result = await tryAskModel(model, system, userMessage);
        // Validate citations reference real segment IDs
        const validIds = new Set(segments.map((s) => s.id));
        result.citations = result.citations.filter((c) => validIds.has(c.segmentId));
        return result;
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
    const res = await fetch(OPENROUTER_URL, {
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
    const res = await fetch(OPENROUTER_URL, {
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
