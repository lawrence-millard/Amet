import test from "node:test";
import assert from "node:assert/strict";
import postgres from "postgres";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:3000";
const sql = process.env.DATABASE_URL
  ? postgres(process.env.DATABASE_URL)
  : null;

async function submit(body, headers = {}) {
  const response = await fetch(`${BASE_URL}/api/waitlist`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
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
let firstSuccess = null;

test("valid submission is accepted and stored", async () => {
  const { response, json } = await submit({
    email: firstEmail,
    name: "Test Person",
    source: "automated-test",
  });
  assert.equal(response.status, 200);
  assert.equal(json.ok, true);
  assert.ok(json.message);
  firstSuccess = { status: response.status, json };

  if (sql) {
    const rows = await sql`select email, name, source from waitlist_entries where email = ${firstEmail}`;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, "Test Person");
    assert.equal(rows[0].source, "automated-test");
  }
});

test("blank optional name (the untouched browser field) is accepted as absent", async () => {
  // The form always includes the name field; an untouched one arrives as "".
  const { response, json } = await submit({
    email: `test-${stamp}-b@example.com`,
    name: "",
    source: "automated-test",
  });
  assert.equal(response.status, 200);
  assert.equal(json.ok, true);

  if (sql) {
    const rows = await sql`select name from waitlist_entries where email = ${"test-" + stamp + "-b@example.com"}`;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].name, null);
  }
});

test("invalid email and over-length name are rejected with 400", async () => {
  const invalidEmail = await submit({ email: "not-an-email" });
  assert.equal(invalidEmail.response.status, 400);
  assert.equal(invalidEmail.json.ok, false);
  assert.ok(invalidEmail.json.error);

  const longName = await submit({
    email: `test-${stamp}-c@example.com`,
    name: "x".repeat(101),
  });
  assert.equal(longName.response.status, 400);
  assert.equal(longName.json.ok, false);
  assert.ok(longName.json.error);
});

test("duplicate email returns the same success response as a fresh signup", async () => {
  const duplicate = await submit({
    email: firstEmail,
    source: "automated-test",
  });
  assert.equal(duplicate.response.status, firstSuccess.status);
  assert.deepEqual(duplicate.json, firstSuccess.json);

  if (sql) {
    const rows = await sql`select count(*)::int as n from waitlist_entries where email = ${firstEmail}`;
    assert.equal(rows[0].n, 1);
  }
});

test("requests are rate-limited per IP and spoofed forwarding headers do not help", async () => {
  // This file has made exactly 5 requests so far; the 6th within the
  // one-minute window is blocked (limit is 5 per IP per minute).
  const blocked = await submit({ email: `test-${stamp}-d@example.com` });
  assert.equal(blocked.response.status, 429);
  assert.equal(blocked.json.ok, false);

  // A client-sent X-Forwarded-For must not mint a fresh bucket.
  const spoofed = await submit(
    { email: `test-${stamp}-e@example.com` },
    { "X-Forwarded-For": `10.1.2.3, 198.51.100.${(stamp % 200) + 1}` },
  );
  assert.equal(spoofed.response.status, 429);
  assert.equal(spoofed.json.ok, false);
});

test.after(async () => {
  if (sql) {
    await sql`delete from waitlist_entries where source = 'automated-test'`;
    await sql`delete from waitlist_entries where email like ${"test-" + stamp + "-%"}`;
    await sql.end();
  }
});
