// ─── Example meeting transcripts for summary / action-item / Q&A quality ────
//
// Used by the offline quality tests (mocked model) and the eval harness
// (scripts/eval-quality.ts, live model). Each fixture targets one quality bar
// from MIL-7.

import type { TranscriptSegment } from "../../lib/services/types";

function segments(
  rows: Array<[speaker: string | null, start: number, end: number, text: string]>,
): TranscriptSegment[] {
  return rows.map(([speakerLabel, startTimeSeconds, endTimeSeconds, text]) => ({
    speakerLabel,
    startTimeSeconds,
    endTimeSeconds,
    text,
  }));
}

/** Deterministic UUID-shaped segment ids so citations can be validated. */
function withIds(segs: TranscriptSegment[]): Array<TranscriptSegment & { id: string }> {
  return segs.map((s, i) => ({
    ...s,
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  }));
}

/**
 * "Pricing review" — a decision-heavy meeting. Contains two explicit
 * decisions, three owned commitments, and concrete numbers, plus some
 * discussion that must NOT be reported as a decision (the archive-tier idea
 * is raised and parked, never agreed).
 */
export const pricingReviewSegments = withIds(
  segments([
    [null, 0, 4, "Pricing review, Monday. Present: Felix, Ava, Priya, Marcus."],
    ["Ava", 4, 14, "Since we shipped the trial last month, 62 percent of trials pick the Starter plan, and only 9 percent ever touch the Pro tier."],
    ["Felix", 14, 26, "The numbers say Starter is underpriced. Usage data backs it up — average usage is 40 percent over the included quota and we are eating it."],
    ["Priya", 26, 40, "If we move Starter from 12 to 19 dollars a month, churn modelling says we stay under 3 percent monthly churn. I modelled it against the last two quarters."],
    ["Ava", 40, 52, "I am worried about the notification. A doubling out of nowhere will generate support tickets. We should give existing customers two billing cycles at the old price."],
    ["Felix", 52, 60, "Agreed. So let's go with 19 dollars for Starter, and existing customers keep 12 for two billing cycles. That's the decision."],
    ["Marcus", 60, 72, "On Pro, nobody buys it because the name says nothing. If we bundled SSO and audit logs into it and called it Team, that might move it."],
    ["Priya", 72, 82, "Interesting, but we have no data on what SSO demand looks like. I'd want to survey first."],
    ["Ava", 82, 90, "Let's park that one — it's not something we can decide today without the survey numbers."],
    ["Felix", 90, 102, "Fair. Priya, can you own the price change? Update the billing config and the pricing page copy by Friday."],
    ["Priya", 102, 110, "Yes, I'll update the billing config and the pricing page copy by Friday."],
    ["Ava", 110, 122, "I'll draft the customer email announcing the change and the two-cycle grandfathering, and send it to Felix for review by Wednesday."],
    ["Marcus", 122, 132, "And I'll set up the SSO demand survey so we have numbers for the Team-tier discussion next month."],
    ["Felix", 132, 142, "Good. One more thing — the annual discount. We decided in September to keep it at 20 percent, that stays as is."],
  ]),
);

/**
 * "Roadmap sync" — a discussion-only meeting. Lots of ideas and status
 * updates but no explicit decision and no owned commitment: both the
 * "Decisions" and "Next Steps" sections must say so, and Q&A must decline
 * questions the transcript cannot answer.
 */
export const roadmapSyncSegments = withIds(
  segments([
    [null, 0, 5, "Roadmap sync, Thursday. Present: Sam, Elena."],
    ["Sam", 5, 18, "Search is still slow on big accounts. We should probably look at moving the index to a dedicated store at some point, but nothing is settled."],
    ["Elena", 18, 32, "The exports feature is half built. I keep going back and forth on whether PDF or CSV should come first — PDF looks nicer in demos, CSV is cheaper to build."],
    ["Sam", 32, 44, "Both are plausible. We'd need real numbers on what customers ask for before committing either way."],
    ["Elena", 44, 56, "Also, someone on the waitlist asked about on-prem. I have no idea if that's a real segment for us. Worth exploring someday, maybe."],
  ]),
);

/** Flat transcript text in the same "[Speaker m:ss] text" shape the pipeline
 * builds from segments before calling summarize(). */
export function transcriptFromSegments(
  segs: Array<{ speakerLabel: string | null; startTimeSeconds: number; text: string }>,
): string {
  return segs
    .map(
      (s) =>
        `[${s.speakerLabel ?? "?"} ${Math.floor(s.startTimeSeconds / 60)}:${String(
          s.startTimeSeconds % 60,
        ).padStart(2, "0")}] ${s.text}`,
    )
    .join("\n");
}

export const pricingReviewTranscript = transcriptFromSegments(pricingReviewSegments);
export const roadmapSyncTranscript = transcriptFromSegments(roadmapSyncSegments);
