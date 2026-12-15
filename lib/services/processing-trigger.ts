import { after } from "next/server";
import { GET as drainProcessingQueue } from "@/app/api/cron/process/route";

type ScheduleAfterResponse = (task: () => Promise<void>) => void;

/** Start the authenticated queue drain without delaying the upload response. */
export function scheduleProcessingDrain(
  schedule: ScheduleAfterResponse = after,
): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;

  try {
    schedule(async () => {
      try {
        const response = await drainProcessingQueue(
          new Request("http://localhost/api/cron/process", {
            headers: { authorization: `Bearer ${secret}` },
          }),
        );
        if (!response.ok) {
          console.error(`[processing-trigger] Drain returned HTTP ${response.status}`);
        }
      } catch (error) {
        console.error(
          "[processing-trigger] Drain failed:",
          error instanceof Error ? error.message : String(error),
        );
      }
    });
    return true;
  } catch (error) {
    console.error(
      "[processing-trigger] Could not schedule drain:",
      error instanceof Error ? error.message : String(error),
    );
    return false;
  }
}
