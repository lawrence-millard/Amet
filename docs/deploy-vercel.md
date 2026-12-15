# Deploying Amet to Vercel

Vercel runs Amet's Next.js app, Neon runs Postgres, Cloudflare R2 holds the audio,
Groq transcribes it, OpenRouter writes the summaries, and a Vercel Cron invocation
drains the processing queue. There is no local Whisper and no long-running worker
in production: Vercel cannot run torch/speechbrain, and it does not keep a process
alive between requests.

You will need accounts and API keys for Neon, Cloudflare, Groq, OpenRouter, Clerk
and Vercel. Nothing here creates accounts for you.

---

## 1. Neon (Postgres)

1. Create a project at <https://console.neon.tech> — region closest to your Vercel
   region (for example `aws-eu-central-1` with Vercel `fra1`).
2. Open **Connect** and copy **both** connection strings:
   - **Pooled** (host ends in `-pooler`): this is the runtime `DATABASE_URL`.
     Amet disables prepared statements automatically for `-pooler` hosts.
   - **Direct** (no `-pooler`): use this one for migrations only.
3. Keep `?sslmode=require` on both.

The free plan is enough to evaluate; it suspends the compute after inactivity, so
the first request after a quiet period is slow by a few seconds.

## 2. Cloudflare R2 (audio storage)

1. In the Cloudflare dashboard open **R2** and **Create bucket**. Name it
   `amet-uploads`.
2. **Manage R2 API Tokens → Create API token**, permission **Object Read & Write**,
   scoped to that bucket. Copy:
   - Account ID (shown on the R2 overview page) → `R2_ACCOUNT_ID`
   - Access Key ID → `R2_ACCESS_KEY_ID`
   - Secret Access Key → `R2_SECRET_ACCESS_KEY` (shown once)
3. Add a CORS policy, or browser uploads fail with an opaque CORS error. Bucket →
   **Settings → CORS Policy**, paste (replace the origin with your deployment
   domain once you have it):

   ```json
   [
     {
       "AllowedOrigins": ["https://your-app.vercel.app"],
       "AllowedMethods": ["PUT", "GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3000
     }
   ]
   ```

   With the CLI: `npx wrangler r2 bucket cors set amet-uploads --file cors.json`.

## 3. Groq (transcription)

1. Create a key at <https://console.groq.com/keys> → `GROQ_API_KEY`. The free tier
   needs no card.
2. Free tier limits to know before you upload a long meeting: **25 MB per request**,
   and rate limits per model. Amet sends one request per meeting, so audio above
   25 MB fails with `Groq transcription failed (413)` in `processing_jobs.last_error`.
   Re-encode long meetings to 16 kHz mono FLAC/MP3 (`ffmpeg -i in.m4a -ar 16000 -ac 1 out.flac`)
   to stay under the limit.

## 4. Clerk (auth)

Use the existing Clerk application — no change to the production instance is
needed for a preview deploy. Copy the keys from the Clerk dashboard
(**API keys**): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`.
If you deploy on a domain Clerk does not know, add that domain under
**Domains** or sign-in will loop.

## 5. Vercel

1. **Add New → Project**, import the GitHub repository, framework preset
   **Next.js**, root directory `./`, build command `next build` (the default).
2. Add the environment variables below for **Production** (and Preview if you want
   previews to work):

   | Variable | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon **pooled** connection string |
   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
   | `CLERK_SECRET_KEY` | Clerk secret key |
   | `R2_ACCOUNT_ID` | Cloudflare account ID |
   | `R2_ACCESS_KEY_ID` | R2 token access key |
   | `R2_SECRET_ACCESS_KEY` | R2 token secret |
   | `R2_BUCKET` | `amet-uploads` |
   | `OPENROUTER_API_KEY` | OpenRouter key |
   | `GROQ_API_KEY` | Groq key |
   | `TRANSCRIBER` | `groq` |
   | `CRON_SECRET` | `openssl rand -hex 32` |
   | `TRUST_PROXY_HEADERS` | `true` |

   Optional: `INLINE_FIRST_JOB=true` makes the commit route run the first job
   before answering (see step 7).

   `TRANSCRIBER=groq` is what keeps Python out of the deployment. Leave
   `FAKE_SERVICES` unset (anything other than `true` uses the real services).
   `TRUST_PROXY_HEADERS=true` is required: without it the production build answers
   the waitlist with 503 by design.

   With the CLI instead of the dashboard:

   ```bash
   vercel link
   for name in DATABASE_URL NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY CLERK_SECRET_KEY \
     R2_ACCOUNT_ID R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_BUCKET \
     OPENROUTER_API_KEY GROQ_API_KEY TRANSCRIBER CRON_SECRET TRUST_PROXY_HEADERS; do
     vercel env add "$name" production
   done
   ```

   Do not paste a secret into a shell history you keep, and do not commit `.env`.

3. **Deploy**. The first build runs `next build` with the same environment.

## 6. Migrations against Neon

Run the migrations from your machine, against the **direct** (unpooled) string:

```bash
git clone https://github.com/lawrence-millard/amet && cd amet
pnpm install --frozen-lockfile
DATABASE_URL="postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require" \
  pnpm db:migrate
```

Check it landed:

```bash
DATABASE_URL="postgresql://…neon.tech/neondb?sslmode=require" node -e '
const postgres = require("postgres");
const sql = postgres(process.env.DATABASE_URL);
sql`select table_name from information_schema.tables where table_schema = $$public$$ order by 1`
  .then((rows) => { console.log(rows.map((r) => r.table_name).join("\n")); return sql.end(); });
'
```

You should see `action_items`, `meetings`, `processing_jobs`, `qa_entries`,
`summaries`, `transcript_segments`, `users`, `waitlist_entries`.

Run migrations again after any future schema change. Vercel does not run them.

### One-time journal repair for databases migrated before 16 December 2026

The 0002 and 0003 journal entries originally carried future timestamps. If a
database applied either entry before the journal correction, align its Drizzle
bookkeeping once before generating or applying another migration:

```bash
DATABASE_URL="postgresql://user:pass@ep-xxx.eu-central-1.aws.neon.tech/neondb?sslmode=require" \
  pnpm db:repair-journal
```

The command matches each SQL file's SHA-256 hash to the existing migration row,
updates only mismatched timestamps, and does not rerun or alter application
tables. Then run `pnpm db:migrate` normally. Fresh databases do not need the
repair.

## 7. Cron: draining the queue

`vercel.json` registers `GET /api/cron/process` on the schedule `0 3 * * *`, and
Vercel sends `Authorization: Bearer $CRON_SECRET` (it uses the env var literally
named `CRON_SECRET`). The route claims up to three jobs per invocation — a whole
meeting is transcription, summary and action items — and returns
`{"ok":true,"processed":3,"jobs":[…],"errors":[]}`. It answers **401** without the
secret, and 401 in any environment where `CRON_SECRET` is unset.

**Plan limit, read this before you pick a schedule.** Vercel Hobby accepts cron
jobs that run **once per day at most**; a sub-daily expression fails the
deployment with *"Hobby accounts are limited to daily Cron Jobs"*. A day of
waiting for a finished transcript is not acceptable, so pick one of these.

**Best on Pro: `*/2 * * * *`.** Change `vercel.json` to

```json
{ "crons": [{ "path": "/api/cron/process", "schedule": "*/2 * * * *" }] }
```

and redeploy. Nothing else changes, nothing to host, and the drain runs inside
Vercel with `CRON_SECRET` already wired. Tradeoff: Pro is $20/month per member.

**Best on Hobby: the scheduled workflow already in the repository.** No card and
no hosting: `.github/workflows/drain.yml` calls the route every five minutes and
fails the run on any non-2xx, so a wrong secret is visible in the Actions log.
Nothing in the file needs editing — add two repository settings (**Settings →
Secrets and variables → Actions**):

| Kind | Name | Value |
| --- | --- | --- |
| Variable | `VERCEL_APP_URL` | `https://your-app.vercel.app` (no trailing slash needed) |
| Secret | `CRON_SECRET` | the same value you gave Vercel |

Then run it once by hand: **Actions → drain → Run workflow**. A green run with a
`processed` count means it works; a 401 means the two `CRON_SECRET` values differ.
That header is the only thing the route checks.

The underlying request, if you would rather use cron-job.org or your own uptime
monitor (**Create cronjob** → URL below, every 5 minutes,
**Advanced → Headers** → `Authorization: Bearer <CRON_SECRET>`):

```bash
curl -sS -H "Authorization: Bearer $CRON_SECRET" \
  https://your-app.vercel.app/api/cron/process
```

What to expect from either free path:

- scheduling is not exact — GitHub's scheduler is frequently 5–15 minutes late
  under load and disables schedules after 60 days of repository inactivity;
  cron-job.org is usually within a minute but its free tier rate-limits.
- each hit handles three jobs, so one meeting needs one hit; a backlog of five
  meetings needs two or three hits, i.e. up to ten minutes.
- a five-minute cadence means an upload takes roughly one to six minutes to a
  transcript rather than the ~15 seconds Pro's two-minute cron gives.

**Cheapest in-app alternative: `INLINE_FIRST_JOB=true`.** The commit route then
runs one job before it answers, so the meeting starts processing the moment the
upload lands and the rest of the queue still drains on the schedule. It costs
request time (the client waits while the first job runs, bounded by the function
duration) and it does not replace a scheduler — a queue still only finishes when
something calls the route.

Check that a drain actually drained:

```sql
select job_type, status, attempt, last_error, started_at from processing_jobs
order by created_at desc limit 10;                                  -- all completed?
select status, count(*) from meetings group by status;              -- any 'uploaded' left?
```

A meeting still `uploaded` with its transcription job `pending` means nothing is
calling the route: confirm the scheduler fires (Actions log or cron-job.org
history) and that the secret it sends matches the Vercel environment variable.

## 8. What to check afterwards

1. `https://your-app.vercel.app` renders the landing page.
2. Sign up / sign in works, and `/app` loads with an empty dashboard.
3. Upload a short clip (< 25 MB) on `/app/upload`. The row appears in `meetings`
   with `status = 'uploaded'`, then `processing`.
4. Trigger one drain run (cron or the curl above) and watch:

   ```sql
   select job_type, status, attempt, last_error from processing_jobs
   order by created_at desc limit 10;
   select segment_index, speaker_label, start_time_seconds, text
   from transcript_segments order by segment_index limit 5;
   ```

   A good run ends with three `completed` jobs, `meetings.status = 'completed'`,
   transcript segments labelled `Speaker 1`, and a summary on the meeting page.
5. Open the transcript, the summary, an export (PDF) and Ask — those do not need
   the queue.
6. Waitlist form: submit one address, confirm 200, then delete it.

## 9. Troubleshooting the first three failures

**The cron route answers 401.** Vercel only signs the request when an environment
variable named exactly `CRON_SECRET` exists in the environment being deployed, and
the deployed route reads the same value. Check `vercel env ls` (it should list
`CRON_SECRET` for Production), redeploy after adding it, and confirm a manual curl
with the same header returns 200. `{"ok":false,"error":"Unauthorised."}` is the
route refusing; a 401 from Clerk's middleware is different and would not carry
that body.

**A job stays `pending`, or fails and retries.** Read `processing_jobs.last_error`.
The three common messages:
- `GROQ_API_KEY is not set` → the variable is missing from this environment.
- `Groq transcription failed (401)` → the key is wrong or revoked.
- `Groq transcription failed (413)` → audio above the 25 MB free-tier limit;
  re-encode as 16 kHz mono.
A failed stage is retried up to `max_attempts` (3) on later invocations and then
marked `failed`, with the meeting marked `failed` too. Nothing is ever written
from a failed transcription, so a retry is always safe.

**The upload fails in the browser, or `commit` says the object is missing.** The
browser talks to R2 directly with a presigned PUT, so the bucket CORS policy must
allow your deployment origin with `PUT`, and the object must be readable by the
app's server credentials. Confirm the object exists
(`npx wrangler r2 object get amet-uploads/<key>`), that `R2_BUCKET` matches the
bucket name, and that the CORS origin is the exact deployment domain (not
`localhost`, not a wildcard on a different scheme).

Two more, seen before: the landing page's waitlist answers 503 in production
unless `TRUST_PROXY_HEADERS=true`; and sign-in loops if the deployment domain is
not added to the Clerk application's allowed domains.

## 10. Local development keeps working

Nothing above is needed to run Amet locally:

```bash
docker compose up -d db          # Postgres on :5432
pnpm install --frozen-lockfile
cp .env.example .env             # FAKE_SERVICES=false, TRANSCRIBER=local
pnpm db:migrate
pnpm dev
```

With `TRANSCRIBER` unset (or `local`) the app shells out to `.venv` faster-whisper
plus speechbrain diarisation, and the in-process worker loop drains the queue
because `CRON_SECRET` is unset and `NODE_ENV` is not `production`. Set
`CRON_SECRET` locally to switch the loop off and exercise the cron route instead:

```bash
CRON_SECRET=dev-secret pnpm dev
curl -sS -H "Authorization: Bearer dev-secret" http://localhost:3000/api/cron/process
```
