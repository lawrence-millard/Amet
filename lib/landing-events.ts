import { db } from "@/db";
import { landingEvents } from "@/db/schema";

import type { LandingEvent } from "@/lib/validation";

// Best-effort funnel recording: a failed event insert is logged and swallowed
// so analytics can never break a signup or surface an error to a visitor.
export async function recordLandingEvent(
  event: LandingEvent,
  source: string,
): Promise<void> {
  try {
    await db.insert(landingEvents).values({ event, source });
  } catch (error) {
    console.error("landing event insert failed", {
      name: error instanceof Error ? error.name : typeof error,
    });
  }
}
