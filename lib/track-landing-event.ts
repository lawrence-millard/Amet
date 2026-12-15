import type { LandingEvent } from "@/lib/validation";

// Fire-and-forget funnel beacon. A failed or ignored request must never
// disturb the visit, so errors are swallowed and the promise is dropped.
export function trackLandingEvent(
  event: LandingEvent,
  source: string,
): void {
  try {
    void fetch("/api/landing-event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, source }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Analytics must never break the page.
  }
}
