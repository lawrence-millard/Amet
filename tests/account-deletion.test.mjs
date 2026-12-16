import test from "node:test";
import assert from "node:assert/strict";

import {
  completeAccountDeletion,
  handleAccountDeletionResponse,
} from "../app/app/settings/deletion.ts";

test("account deletion signs out before leaving settings", async () => {
  const events = [];
  await completeAccountDeletion(
    async () => {
      events.push("signed out");
    },
    () => events.push("navigated"),
  );
  assert.deepEqual(events, ["signed out", "navigated"]);
});

test("account deletion still leaves settings when sign-out fails", async () => {
  let navigated = false;
  await completeAccountDeletion(
    () => Promise.reject(new Error("Clerk unavailable")),
    () => {
      navigated = true;
    },
  );
  assert.equal(navigated, true);
});

test("partial account deletion returns its warning without completing sign-out", async () => {
  const warning = "Identity deletion may need a retry. Contact support if this persists.";
  const response = Response.json({ ok: true, warning }, { status: 202 });
  let completions = 0;

  const result = await handleAccountDeletionResponse(response, async () => {
    completions += 1;
  });

  assert.deepEqual(result, { warning });
  assert.equal(completions, 0);
});

test("only a complete account deletion invokes the completion flow", async () => {
  const response = Response.json({ ok: true });
  let completions = 0;

  const result = await handleAccountDeletionResponse(response, async () => {
    completions += 1;
  });

  assert.deepEqual(result, {});
  assert.equal(completions, 1);
});
