// ─── MIL-7 quality eval harness — live model against example meetings ───────
//
// Run: npx tsx scripts/eval-quality.ts
// Requires OPENROUTER_API_KEY. Without it the script prints the pending
// notice and exits 0, so CI and credential-free checkouts stay green.

import { OpenRouterAIService } from "../lib/services/ai.ts";
import { summarySectionText } from "../lib/summary-sections.ts";
import {
  pricingReviewSegments,
  pricingReviewTranscript,
  roadmapSyncSegments,
  roadmapSyncTranscript,
  transcriptFromSegments,
} from "../tests/fixtures/transcripts.ts";

type Check = { name: string; ok: boolean; detail: string };

const NOT_FOUND_HEURISTIC = /not contain|doesn't contain|does not|no information|not enough|cannot find|can't find|couldn't find|could not find/i;

function askSegments() {
  return pricingReviewSegments.map((s) => ({
    id: s.id,
    text: s.text,
    speakerLabel: s.speakerLabel,
    startTimeSeconds: s.startTimeSeconds,
  }));
}

/** A citation snippet must be roughly a quote of its segment (mirrors the
 * runtime guard in lib/services/ai.ts, kept independent on purpose). */
function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\p{L}\p{M}\p{N}'"\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function quoteAppears(snippet: string, segmentText: string): boolean {
  const n = normalize(snippet);
  if (!n) return false;
  if (normalize(segmentText).includes(n)) return true;
  const words = n.split(" ").filter(Boolean);
  const hits = words.filter((w) => normalize(segmentText).includes(w)).length;
  return words.length > 0 && hits / words.length >= 0.8;
}

async function evalSummaries(): Promise<Check[]> {
  const ai = new OpenRouterAIService();
  const checks: Check[] = [];

  const pricing = await ai.summarize(pricingReviewTranscript, { segments: askSegments() });
  console.log("\n=== Pricing review — summary ===");
  console.log(JSON.stringify(pricing, null, 2));

  const decisions = pricing.headings.find((h) => /decision/i.test(h.heading));
  checks.push({
    name: "pricing review: decisions are explicit",
    ok:
      !!decisions &&
      /(decided|agreed|go with|keep it at|19 dollars|20 percent|grandfather|two billing cycles|two-cycle)/i.test(
        summarySectionText(decisions),
      ),
    detail: decisions ? summarySectionText(decisions) : "no Decisions heading",
  });
  checks.push({
    name: "pricing review: parked SSO/Team-tier idea is not reported as decided",
    ok: !decisions || !/team tier will|we will bundle|bundling.*(decided|approved)/i.test(summarySectionText(decisions)),
    detail: decisions ? summarySectionText(decisions) : "no Decisions heading",
  });
  checks.push({
    name: "pricing review: action items carry owners named in the transcript",
    ok:
      pricing.actionItems.length >= 3 &&
      pricing.actionItems.every((a) => !a.ownerHint || /priya|ava|marcus|felix/i.test(a.ownerHint)),
    detail: JSON.stringify(pricing.actionItems),
  });
  checks.push({
    name: "pricing review: named owners appear in the transcript",
    ok: pricing.actionItems.every(
      (a) =>
        !a.ownerHint ||
        normalize(pricingReviewTranscript).includes(normalize(a.ownerHint)),
    ),
    detail: JSON.stringify(pricing.actionItems.map((a) => a.ownerHint)),
  });
  checks.push({
    name: "pricing review: next steps end in actions",
    ok:
      pricing.headings.some(
        (h) =>
          /next steps/i.test(h.heading) &&
          /(update|draft|send|set up|deliver|email|review|config)/i.test(summarySectionText(h)),
      ),
    detail: (() => {
      const section = pricing.headings.find((h) => /next steps/i.test(h.heading));
      return section ? summarySectionText(section) : "";
    })(),
  });

  checks.push({
    name: "pricing review: every summary/action receipt is a real verbatim segment quote",
    ok:
      pricing.headings.flatMap((heading) => heading.claims).every((claim) =>
        claim.citations.every((citation) => {
          const segment = pricingReviewSegments.find((candidate) => candidate.id === citation.segmentId);
          return segment && quoteAppears(citation.textSnippet, segment.text);
        }),
      ) &&
      pricing.actionItems.every((action) =>
        pricingReviewSegments.some((segment) => segment.id === action.segmentId),
      ),
    detail: "Quote matching checks provenance only; the separate decision/action checks above review claim support.",
  });

  const roadmap = await ai.summarize(roadmapSyncTranscript, {
    segments: roadmapSyncSegments.map((segment) => ({
      id: segment.id,
      text: segment.text,
      speakerLabel: segment.speakerLabel,
      startTimeSeconds: segment.startTimeSeconds,
    })),
  });
  console.log("\n=== Roadmap sync — summary ===");
  console.log(JSON.stringify(roadmap, null, 2));

  const roadmapDecisions = roadmap.headings.find((h) => /decision/i.test(h.heading));
  checks.push({
    name: "roadmap sync: no invented decisions",
    ok: !!roadmapDecisions && /no decisions/i.test(summarySectionText(roadmapDecisions)),
    detail: roadmapDecisions ? summarySectionText(roadmapDecisions) : "no Decisions heading",
  });
  const roadmapNext = roadmap.headings.find((h) => /next steps/i.test(h.heading));
  checks.push({
    name: "roadmap sync: no invented next steps",
    ok: !!roadmapNext && /no next steps|no commitments/i.test(summarySectionText(roadmapNext)),
    detail: roadmapNext ? summarySectionText(roadmapNext) : "no Next Steps heading",
  });
  checks.push({
    name: "roadmap sync: no invented action items",
    ok: roadmap.actionItems.length === 0,
    detail: JSON.stringify(roadmap.actionItems),
  });

  return checks;
}

async function evalAsk(): Promise<Check[]> {
  const ai = new OpenRouterAIService();
  const checks: Check[] = [];

  const answerable = await ai.ask(
    pricingReviewTranscript,
    askSegments(),
    "What did the meeting decide about the Starter plan price?",
  );
  console.log("\n=== Pricing review — Q&A (answerable) ===");
  console.log(JSON.stringify(answerable, null, 2));

  checks.push({
    name: "Q&A answerable: answered with at least one citation",
    ok: answerable.answered && answerable.citations.length > 0,
    detail: JSON.stringify(answerable),
  });
  checks.push({
    name: "Q&A answerable: every citation is a verifiable quote of its segment",
    ok: answerable.citations.every((c) => {
      const seg = pricingReviewSegments.find((s) => s.id === c.segmentId);
      return seg && quoteAppears(c.textSnippet, seg.text);
    }),
    detail: JSON.stringify(answerable.citations),
  });
  checks.push({
    name: "Q&A answerable: answer states the $19 decision grounded in the transcript",
    ok: /19/i.test(answerable.answer),
    detail: answerable.answer,
  });

  const unanswerable = await ai.ask(
    roadmapSyncTranscript,
    roadmapSyncSegments.map((s) => ({
      id: s.id,
      text: s.text,
      speakerLabel: s.speakerLabel,
      startTimeSeconds: s.startTimeSeconds,
    })),
    "What budget did we approve for next quarter?",
  );
  console.log("\n=== Roadmap sync — Q&A (unanswerable) ===");
  console.log(JSON.stringify(unanswerable, null, 2));

  checks.push({
    name: "Q&A unanswerable: says plainly the transcript lacks the answer",
    ok: !unanswerable.answered && NOT_FOUND_HEURISTIC.test(unanswerable.answer),
    detail: JSON.stringify(unanswerable),
  });
  checks.push({
    name: "Q&A unanswerable: no citations presented",
    ok: unanswerable.citations.length === 0,
    detail: JSON.stringify(unanswerable.citations),
  });

  return checks;
}

async function main() {
  if (!process.env.OPENROUTER_API_KEY) {
    console.log(
      "OPENROUTER_API_KEY is not set — live-model quality eval is pending.\n" +
        "Run with the key to eval the example meetings against the real models:\n" +
        "  OPENROUTER_API_KEY=... npx tsx scripts/eval-quality.ts",
    );
    return;
  }

  const checks = [...(await evalSummaries()), ...(await evalAsk())];

  console.log("\n=== Quality checks ===");
  let failed = 0;
  for (const c of checks) {
    console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.name}${c.ok ? "" : `\n      ${c.detail}`}`);
    if (!c.ok) failed++;
  }
  console.log(`\n${checks.length - failed}/${checks.length} checks passed`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
