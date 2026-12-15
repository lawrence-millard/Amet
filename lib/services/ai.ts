// ─── OpenRouter AI service for summaries via free models ────────────────────
//
// Uses OpenRouter's OpenAI-compatible chat completions API. Picks from a
// fallback list of free models, validates JSON output against a schema,
// retries once on parse failure, and handles 429 with backoff.

import type { AIService, SummaryResult, SummaryHeadings, ActionItem } from "./types";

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

    const userMessage = `Meeting transcript:\n\n${transcript.slice(0, 15000)}`;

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

    // Parse and validate JSON — strip markdown fences if present
    let cleanRaw = raw.trim();
    if (cleanRaw.startsWith("```")) {
      const parts = cleanRaw.split("```");
      cleanRaw = parts.length >= 2 ? parts[1].replace(/^json\s*/i, "").trim() : cleanRaw;
    }

    try {
      const parsed = JSON.parse(cleanRaw) as AIOutput;

      // Validate structure
      if (!Array.isArray(parsed.headings)) {
        throw new Error("Missing headings array in AI response");
      }
      if (!Array.isArray(parsed.actionItems)) {
        throw new Error("Missing actionItems array in AI response");
      }

      // Validate headings
      for (const h of parsed.headings) {
        if (typeof h.heading !== "string" || typeof h.content !== "string") {
          throw new Error("Invalid heading structure in AI response");
        }
      }

      // Validate action items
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
      if (attempt === 0) {
        // Retry once — the free model might have produced malformed JSON
        continue;
      }
      throw new Error(
        `OpenRouter JSON parse error (${model}): ${
          parseErr instanceof Error ? parseErr.message : String(parseErr)
        }`,
      );
    }
  }

  throw new Error(`OpenRouter ${model}: JSON validation failed after retry`);
}
