import test from "node:test";
import assert from "node:assert/strict";
import { remainingMs, withBudget } from "../lib/services/budget.ts";

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

for (const first of ["first", "second"] as const) {
  test(`overlapping budgets stay isolated when the ${first} scope finishes first`, async () => {
    let firstRemaining: number | null | undefined;
    let secondRemaining: number | null | undefined;

    await Promise.all([
      withBudget(10_000, async () => {
        await pause(first === "first" ? 0 : 20);
        firstRemaining = remainingMs();
      }),
      withBudget(20_000, async () => {
        await pause(first === "second" ? 0 : 20);
        secondRemaining = remainingMs();
      }),
    ]);

    assert.ok(firstRemaining !== undefined && firstRemaining !== null, "the first scope must retain its own deadline");
    assert.ok(secondRemaining !== undefined && secondRemaining !== null, "the second scope must retain its own deadline");
    assert.equal(remainingMs(), null, "the parent scope was never budgeted");
  });
}

test("after one overlapping scope clears, the survivor still bounds external calls", async () => {
  const first = withBudget(10_000, async () => {
    await pause(0);
  });
  const second = withBudget(20_000, async () => {
    await pause(20);
    return remainingMs();
  });

  const [, surviving] = await Promise.all([first, second]);
  assert.ok(surviving !== null && surviving > 0);
});
