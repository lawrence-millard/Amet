import test from "node:test";
import assert from "node:assert/strict";

const connectionString = process.env.DATABASE_URL;
const skipDb = !connectionString;
let closeDb: (() => Promise<void>) | null = null;

async function modules() {
  const [{ syncLocalUser }, { db, schema }] = await Promise.all([
    import("../lib/local-user.ts"),
    import("../db/index.ts"),
  ]);
  closeDb = () => db.$client.end();
  return { syncLocalUser, db, schema };
}

test.after(async () => {
  if (closeDb) await closeDb();
});

test("concurrent first requests share one local user", { skip: skipDb }, async () => {
  const { syncLocalUser, db, schema } = await modules();
  const { eq } = await import("drizzle-orm");
  const clerkId = `clerk-race-${crypto.randomUUID()}`;
  const profile = { clerkId, email: "race@example.com", name: "Race Test" };

  try {
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => syncLocalUser(profile)),
    );
    assert.deepEqual(
      results.filter((result) => result.status === "rejected"),
      [],
      "every concurrent request should authenticate",
    );

    const ids = results.map((result) => {
      assert.equal(result.status, "fulfilled");
      return result.value.id;
    });
    assert.equal(new Set(ids).size, 1, "all requests should return the same row");

    const rows = await db.query.users.findMany({
      where: eq(schema.users.clerkId, clerkId),
    });
    assert.equal(rows.length, 1);
  } finally {
    await db.delete(schema.users).where(eq(schema.users.clerkId, clerkId));
  }
});

test("profile sync preserves metadata updates and account reactivation", { skip: skipDb }, async () => {
  const { syncLocalUser, db, schema } = await modules();
  const { eq } = await import("drizzle-orm");
  const clerkId = `clerk-sync-${crypto.randomUUID()}`;

  try {
    const created = await syncLocalUser({
      clerkId,
      email: "old@example.com",
      name: "Old Name",
    });
    await db
      .update(schema.users)
      .set({ deletedAt: new Date() })
      .where(eq(schema.users.id, created.id));

    const synced = await syncLocalUser({
      clerkId,
      email: "new@example.com",
      name: "New Name",
    });
    assert.equal(synced.id, created.id);
    assert.equal(synced.email, "new@example.com");
    assert.equal(synced.name, "New Name");
    assert.equal(synced.deletedAt, null);
  } finally {
    await db.delete(schema.users).where(eq(schema.users.clerkId, clerkId));
  }
});
