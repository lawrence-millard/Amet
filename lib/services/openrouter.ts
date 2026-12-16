import { timeoutWithinBudget } from "./budget";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_TIMEOUT_MS = 45_000;

const FALLBACK_MODELS = [
  process.env.OPENROUTER_MODEL,
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "z-ai/glm-5.3:free",
  "google/gemma-4-31b-it:free",
].filter(Boolean) as string[];

export interface OpenRouterRequest<T> {
  title: string;
  system: string;
  userMessage: string;
  temperature: number;
  maxTokens?: number;
  parse: (output: unknown) => T;
}

export async function requestOpenRouter<T>(
  request: OpenRouterRequest<T>,
): Promise<T> {
  let lastError: Error | null = null;

  for (const model of FALLBACK_MODELS) {
    try {
      return await tryModel(model, request);
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (
        lastError.message.includes("429") ||
        lastError.message.includes("rate")
      ) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
  }

  throw lastError ?? new Error("All OpenRouter models failed");
}

export function resolveOpenRouterTimeoutMs(): number {
  const configured = Number(process.env.OPENROUTER_TIMEOUT_MS);
  const capped = Math.min(
    Number.isFinite(configured) && configured > 0
      ? configured
      : DEFAULT_TIMEOUT_MS,
    MAX_TIMEOUT_MS,
  );
  return timeoutWithinBudget(capped);
}

async function tryModel<T>(
  model: string,
  request: OpenRouterRequest<T>,
): Promise<T> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetchWithTimeout(model, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": "https://amet.local",
        "X-Title": request.title,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.userMessage },
        ],
        max_tokens: request.maxTokens ?? 2048,
        temperature: request.temperature,
      }),
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(
        `OpenRouter ${response.status} (${model}): ${body.slice(0, 300)}`,
      );
    }

    const data = (await response.json()) as {
      choices: Array<{ message: { content: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) throw new Error(`OpenRouter empty response (${model})`);

    let cleanRaw = raw.trim();
    if (cleanRaw.startsWith("```")) {
      const parts = cleanRaw.split("```");
      cleanRaw =
        parts.length >= 2
          ? parts[1].replace(/^json\s*/i, "").trim()
          : cleanRaw;
    }

    try {
      return request.parse(JSON.parse(cleanRaw));
    } catch (parseError) {
      if (attempt === 0) continue;
      throw new Error(
        `OpenRouter JSON parse error (${model}): ${
          parseError instanceof Error ? parseError.message : String(parseError)
        }`,
      );
    }
  }

  throw new Error(`OpenRouter ${model}: JSON validation failed after retry`);
}

async function fetchWithTimeout(
  model: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(OPENROUTER_URL, {
      ...init,
      signal: AbortSignal.timeout(resolveOpenRouterTimeoutMs()),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new Error(`OpenRouter request timed out (${model})`);
    }
    throw error;
  }
}
