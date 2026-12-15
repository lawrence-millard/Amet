import test from "node:test";
import assert from "node:assert/strict";

const originalSecret = process.env.CRON_SECRET;
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

async function scheduleProcessingDrain(
  schedule: (task: () => Promise<void>) => void,
): Promise<boolean> {
  const trigger = await import("../lib/services/processing-trigger.ts");
  return trigger.scheduleProcessingDrain(schedule);
}

test.afterEach(() => {
  if (originalSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = originalSecret;
});

test("processing trigger schedules a post-response drain", async () => {
  process.env.CRON_SECRET = "test-cron-secret";
  let task: (() => Promise<void>) | undefined;

  const scheduled = await scheduleProcessingDrain((callback) => {
    task = callback;
  });

  assert.equal(scheduled, true);
  assert.ok(task, "the drain must be registered with Next's after() hook");
});

test("processing trigger leaves local development to the in-process worker", async () => {
  delete process.env.CRON_SECRET;
  let calls = 0;

  const scheduled = await scheduleProcessingDrain(() => {
    calls++;
  });

  assert.equal(scheduled, false);
  assert.equal(calls, 0);
});

test("processing trigger does not fail an already-committed upload if scheduling fails", async () => {
  process.env.CRON_SECRET = "test-cron-secret";

  const scheduled = await scheduleProcessingDrain(() => {
    throw new Error("no request scope");
  });

  assert.equal(scheduled, false);
});
