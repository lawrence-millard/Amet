import test from "node:test";
import assert from "node:assert/strict";

import { completeAccountDeletion } from "../app/app/settings/deletion.ts";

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
