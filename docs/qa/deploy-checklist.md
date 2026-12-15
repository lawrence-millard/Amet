# Production deploy QA checklist

Every production deploy of Amet passes this checklist before it is called done.
Run it after Vercel finishes the production build, record the result on the
Linear issue for the release (attach the filled-in result template from the
bottom of this file), and never print a secret value — env vars are checked
**by name only**, and any credential used during the run is cleaned up
afterwards.

- **Site:** https://www.amett.tech (Vercel production)
- **When:** after every production deploy, and after any domain, DNS, Clerk,
  R2 or environment-variable change even without a code deploy.

## 1. The site loads on the intended transport

```bash
curl -s -o /dev/null -w "%{http_code}\n" https://www.amett.tech/
curl -sI https://www.amett.tech/ | grep -Ei '^(server|x-vercel-id|content-type)'
```

- [ ] `200` on `/`.
- [ ] `server: Vercel` and an `x-vercel-id` header — the custom domain is
  serving the Vercel deployment, not a stale host or a parking page.
- [ ] The deployed transcription transport is the intended one: Vercel runs no
  Python, so production must have `TRANSCRIBER=groq` (Vercel dashboard →
  Settings → Environment Variables, **check the name and value presence only**).
  If it was ever `local`, re-set it and redeploy.

## 2. Clerk sign-in works (and the test user is deleted afterwards)

- [ ] `https://www.amett.tech/sign-in` returns 200 and the page references the
  **live** Clerk publishable key (`pk_live_…`, never `pk_test_…`).
- [ ] Clerk's JS is served from the configured domain (currently
  `clerk.amett.tech`), and `www.amett.tech` is still listed under the Clerk
  application's allowed domains — a sign-in loop here means a domain change
  was not registered with Clerk.
- [ ] Create a dedicated test user (e.g. `qa+<date>@…`) through the sign-up
  flow, sign in, and confirm `/app` loads with an empty dashboard.
- [ ] **Cleanup, same day:** delete the test user in the Clerk dashboard, then
  remove its data in Neon (direct connection):

  ```sql
  -- find the id: select id, email from users where email like 'qa+%';
  delete from action_items      where meeting_id in (select id from meetings where user_id = '<id>');
  delete from summaries         where meeting_id in (select id from meetings where user_id = '<id>');
  delete from transcript_segments where meeting_id in (select id from meetings where user_id = '<id>');
  delete from processing_jobs   where meeting_id in (select id from meetings where user_id = '<id>');
  delete from qa_entries        where meeting_id in (select id from meetings where user_id = '<id>');
  delete from meetings          where user_id = '<id>';
  delete from users             where id = '<id>';
  ```

- [ ] R2 objects uploaded by the test user are deleted (`npx wrangler r2 object
  delete amet-uploads/<key> --remote` — without `--remote` Wrangler only
  touches local dev storage), or confirmed overwritten by retention rules.

## 3. R2 upload works from the production origin

The browser uploads audio directly to R2 with a presigned PUT, so the bucket
CORS policy must still allow the exact production origin.

- [ ] Bucket CORS policy (`amet-uploads` → Settings → CORS policy, or
  `npx wrangler r2 bucket cors list amet-uploads`) lists
  `https://www.amett.tech` in `AllowedOrigins` with `PUT` in
  `AllowedMethods` — recheck after **any** domain change; a mismatch shows up
  as an opaque browser CORS error.
- [ ] Sign in as the test user, upload a short clip (< 25 MB) on `/app/upload`,
  and confirm the meeting row appears with `status = 'uploaded'`.
- [ ] Delete the test upload when done (bucket and database, see step 2).

## 4. Cron drain returns ok and processing completes

```bash
# Without the secret the route must refuse:
curl -s https://www.amett.tech/api/cron/process
# → {"ok":false,"error":"Unauthorised."} with HTTP 401

# With the secret (GitHub Actions "drain" workflow uses the same call):
curl -sS -w "\nHTTP %{http_code}\n" \
  -H "Authorization: Bearer $CRON_SECRET" \
  https://www.amett.tech/api/cron/process
# → {"ok":true,"processed":N,"jobs":[…],"errors":[]}
```

- [ ] Unauthenticated request answers `401 {"ok":false,"error":"Unauthorised."}`
  (proves the route is deployed and the secret is enforced).
- [ ] Authenticated request answers `{"ok":true,…}` with no `errors`.
- [ ] Processing actually completed — Neon (direct connection):

  ```sql
  select job_type, status, attempt, last_error from processing_jobs
    order by created_at desc limit 10;          -- recent jobs completed
  select status, count(*) from meetings group by status;
  -- no meeting stuck in 'uploaded' with a pending transcription job
  ```

  A meeting stuck `uploaded` means nothing is calling the route: check the
  scheduler (Vercel cron in `vercel.json`, or the GitHub `drain` workflow run
  log, which fails visibly on a 401) and that the secret it sends matches
  Vercel's `CRON_SECRET`.

## 5. One real end-to-end meeting flow

- [ ] From the test user's session, run **one** meeting through the whole
  pipeline: audio upload (< 25 MB, re-encode to 16 kHz mono if larger) **or** a
  pasted transcript → drain via step 4 → the meeting page shows the
  transcript, a structured summary, and action items.
- [ ] The export (PDF) downloads and Ask answers about the meeting.
- [ ] Failures, if any, are visible in `processing_jobs.last_error` — do not
  call the deploy done while a stage is failing.
- [ ] Delete the meeting, its rows and its R2 object (step 2 cleanup).

## 6. Environment variables present, by name only

Vercel dashboard → Settings → Environment Variables. Check **presence only**
in each of Production, Preview, Development; never copy or print a value:

- [ ] Production: `DATABASE_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
  `CLERK_SECRET_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`,
  `TRANSCRIBER` (`groq`), `CRON_SECRET`, `TRUST_PROXY_HEADERS` (`true`).
- [ ] Preview: the same set (required for previews to work at all).
- [ ] Development: local `.env` per `docs/deploy-vercel.md`; `FAKE_SERVICES`
  unset in production (anything other than `true` uses the real services).
- [ ] After adding or changing any variable, a **redeploy** happened — Vercel
  does not apply env changes to an already-built deployment.

## Result template

Copy into the Linear issue comment for the release, fill every line, attach
screenshots or command output as evidence:

```markdown
Deploy QA — <date>, <deploy/commit> — runner: <name>
1. Site loads / transport:    PASS / FAIL / BLOCKED — <evidence>
2. Clerk sign-in (+cleanup):  PASS / FAIL / BLOCKED — <evidence>
3. R2 upload from origin:     PASS / FAIL / BLOCKED — <evidence>
4. Cron drain ok + completed: PASS / FAIL / BLOCKED — <evidence>
5. End-to-end meeting flow:   PASS / FAIL / BLOCKED — <evidence>
6. Env vars present (names):  PASS / FAIL / BLOCKED — <evidence>
Test user <email> deleted:    YES / NO / N/A
```

BLOCKED is only acceptable with the reason named (missing credential, missing
access) and a follow-up owner.

---

## First run — 2026-12-15

Scope: unauthenticated external checks only (no Vercel, Clerk, Cloudflare,
Neon or cron credentials available to the runner). Every step that needs a
credential is recorded as BLOCKED with what it needs, not skipped.

| # | Check | Result | Evidence |
| --- | --- | --- | --- |
| 1a | `https://www.amett.tech/` returns 200 | **PASS** | `curl` → `200`, 0.99 s |
| 1b | Served by the intended transport (Vercel production) | **PASS** (external part) | headers: `server: Vercel`, `x-vercel-id: iad1::…` |
| 1c | `TRANSCRIBER=groq` in production env | **BLOCKED** | needs read access to the Vercel dashboard (name-only check) |
| 2a | `/sign-in` loads with the live Clerk key | **PASS** | 200; page references `data-clerk-publishable-key="pk_live_…"`; clerk-js served from `clerk.amett.tech` (custom domain registered) |
| 2b | Real sign-in with a test user + deletion | **BLOCKED** | needs a test account to create and Clerk/Neon access to delete it |
| 3 | R2 upload from the production origin / CORS | **BLOCKED** | needs a signed-in session and the R2 bucket origin (`<account-id>.r2.cloudflarestorage.com`); origin policy cannot be probed anonymously |
| 4a | Cron route refuses unauthenticated calls | **PASS** | `GET /api/cron/process` → `401` with body `{"ok":false,"error":"Unauthorised."}` — route deployed, secret enforced |
| 4b | Cron returns `ok:true` and jobs complete | **BLOCKED** | needs `CRON_SECRET`; also needs Neon access for the follow-up SQL |
| 5 | End-to-end meeting flow | **BLOCKED** | depends on 2b, 3 and 4b |
| 6 | Env vars present by name in prod/preview/dev | **BLOCKED** | needs the Vercel dashboard |
