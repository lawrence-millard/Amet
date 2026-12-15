import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const sql = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL)
  : null;

async function submit(body) {
  const response = await fetch(`${BASE_URL}/api/waitlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { response, json };
}

const stamp = Date.now();
const firstEmail = `test-${stamp}-a@example.com`;

test("valid submission is accepted and stored", async () => {
  const { response, json } = await submit({
    email: firstEmail,
    name: "Test Person",
    source: "automated-test",
  });
  assert.equal(response.status, 200);
  assert.equal(json.ok, true);
  assert.ok(json.message);

  if (sql) {
    const rows = await sql`select email, name, source from waitlist_entries where email = ${firstEmail}`;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Test Person");
    assert.equal(rows[0].source, "automated-test");
  }
});

test("invalid email is rejected with 400 and an error message", async () => {
  for (const email of ["not-an-email", "user @example.com"]) {
    const { response, json } = await submit({ email });
    assert.equal(response.status, 400, `expected 400 for ${email}`);
    assert.equal(json.ok, false);
    assert.ok(json.error);
  }
});

test("duplicate email returns the same success response as a fresh signup", async () => {
  const fresh = await submit({
    email: `test-${stamp}-b@example.com`,
    source: "automated-test",
  });
  assert.equal(fresh.response.status, 200);

  const duplicate = await submit({
    email: firstEmail,
    source: "automated-test",
  });
  assert.equal(duplicate.response.status, fresh.response.status);
  assert.deepEqual(duplicate.json, fresh.json);

  if (sql) {
    const rows = await sql`select count(*)::int as n from waitlist_entries where email = ${firstEmail}`;
    assert.equal(rows[0].n, 1);
  }
});

test("requests are rate-limited per IP", async () => {
  // This file has made exactly 5 requests so far; the 6th within the
  // one-minute window is blocked (limit is 5 per IP per minute).
  const blocked = await submit({ email: `test-${stamp}-c@example.com` });
  assert.equal(blocked.response.status, 429);
  assert.equal(blocked.json.ok, false);
});

test.after(async () => {
  if (sql) {
    await sql`delete from waitlist_entries where source = 'automated-test'`;
    await sql.end();
  }
});
