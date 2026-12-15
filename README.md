# Amet

Amet turns conversations into searchable knowledge and actionable outcomes.
Upload a meeting recording or paste a transcript, get a structured summary
with action items, and build a searchable archive of your conversations.

Amet is in development and not yet available.

## Stack

- Next.js 15 (App Router) with TypeScript
- Tailwind CSS 4
- Drizzle ORM with PostgreSQL (postgres-js driver)
- Clerk (email + password authentication)
- Cloudflare R2 (or S3-compatible) for audio storage
- Local Whisper (faster-whisper) for transcription
- OpenRouter free models for AI summaries
- speechbrain ECAPA embeddings for offline speaker diarisation

## Local development

```sh
pnpm install
cp .env.example .env.local        # set DATABASE_URL and Clerk keys
docker compose up -d              # start Postgres (and optional MinIO)
pnpm db:generate                  # generate migrations from db/schema.ts
pnpm db:migrate                   # apply migrations
pnpm dev
```

### Local S3 storage

For local development without Cloudflare R2, start the bundled S3 server:

```sh
node --experimental-strip-types lib/local-s3-server.ts
```

Set `R2_ENDPOINT=http://localhost:9090` in `.env.local` along with placeholder
`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, and `R2_SECRET_ACCESS_KEY`. The local
server accepts any credentials and stores files under `.local-s3/`.

### Clerk setup

The app uses [Clerk](https://clerk.com) for authentication. After copying
`.env.example` to `.env.local`, replace the placeholder values:

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — the dev instance publishable key
- `CLERK_SECRET_KEY` — the dev instance secret key

The Amet Clerk application ID is `app_3NUHzbMZtLctLZuTTYvhlGtM4V7`. To pull
the keys into your local checkout:

```sh
npx -y clerk@latest auth login
npx -y clerk@latest env pull --app app_3NUHzbMZtLctLZuTTYvhlGtM4V7
```

### Fake services for tests

Set `FAKE_SERVICES=true` to use in-memory fakes for storage, transcription,
and AI summarization. No external credentials are needed.

## Database schema

Tables: `users`, `meetings`, `processing_jobs`, `transcript_segments`,
`summaries`, `action_items`, `waitlist_entries`.

Migrations live in `drizzle/` and are applied with:

```sh
pnpm db:migrate
```

## API routes

All routes under `/api/meetings/` require authentication. All data is scoped
to the signed-in user; accessing another user's meeting returns 404.

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/meetings` | List user's meetings |
| POST | `/api/meetings` | Create meeting with pre-signed upload URL |
| GET | `/api/meetings/:id` | Get meeting with transcript, summary, actions |
| GET | `/api/meetings/:id/status` | Poll processing job statuses |
| POST | `/api/meetings/:id/retry` | Retry failed processing jobs |
| POST | `/api/meetings/:id/process` | Process next pending job |
| PATCH | `/api/meetings/:id/summary` | Update or regenerate summary headings |
| GET/PATCH | `/api/meetings/:id/transcript` | Read or edit transcript segments |
| PATCH | `/api/meetings/:id/actions/:actionId` | Toggle or edit action item |

## Processing pipeline

1. **Upload**: Browser uploads audio directly to R2 via pre-signed URL
2. **Transcription**: local faster-whisper with offline diarisation, or Groq's
   Whisper API when `TRANSCRIBER=groq` (one honest `Speaker 1` label, since Groq
   reports no speakers)
3. **Summary**: an OpenRouter model generates the structured summary (key
   points, decisions, next steps) plus action items with owner hints
4. **Action items**: Toggle done, edit description or owner

Jobs run from the in-process worker in development. On Vercel the process does
not stay alive, so `GET /api/cron/process` (bearer `CRON_SECRET`) drains the
queue instead. See [docs/deploy-vercel.md](docs/deploy-vercel.md) for the Neon,
R2, Groq and Vercel steps.

Failed jobs retry automatically with exponential backoff (up to 3 attempts).
Failed meetings show a retry button.

## Speaker diarisation

Transcription labels every segment with its speaker, offline and without an
API key. After Whisper produces segments, `lib/services/speaker_embed.py`
computes one speechbrain ECAPA speaker embedding per segment (downloaded once
from Hugging Face, then cached in `.venv/models/ecapa`) and
`lib/services/diarisation.ts` clusters those embeddings with average-linkage
agglomerative clustering on cosine distance. Segments are labelled
`Speaker 1`, `Speaker 2`, … in order of first appearance, so reruns of the same
audio produce the same labels.

- `DIARISATION=off` skips labelling (segments then carry a null speaker).
- `DIARISATION_THRESHOLD` overrides the cosine distance below which two
  voices are treated as the same speaker (default `0.35`).
- `SPEAKER_MODEL_DIR` overrides where the model is cached.

The Python environment needs `faster-whisper`, `speechbrain`, `torch` and
`torchaudio`. Install CPU builds and pin PyAV, since faster-whisper 1.2 calls
a PyAV API that 17+ removed:

```sh
python3 -m venv .venv
.venv/bin/pip install torch torchaudio --index-url https://download.pytorch.org/whl/cpu
.venv/bin/pip install speechbrain faster-whisper "av==16.0.0"
```

If the embedder fails, the transcript is kept with null speaker labels and the
failure is logged; it never silently collapses everyone into one speaker.

## Tests

On a fresh clone, run the hermetic unit and mocked-service suites:

```sh
pnpm test:all
```

Database cases are skipped unless `DATABASE_URL` is explicitly set. To include
them, start and migrate the local Postgres first (the IPv4 URL avoids hosts
where `localhost` resolves to IPv6 while compose publishes IPv4):

```sh
docker compose up -d db
DATABASE_URL=postgresql://amet:amet@127.0.0.1:5432/amet pnpm db:migrate
DATABASE_URL=postgresql://amet:amet@127.0.0.1:5432/amet FAKE_SERVICES=true pnpm test:all
```

HTTP integration cases are separately opt-in through `BASE_URL`, so an
accidental server on port 3000 is never tested silently. With `pnpm dev`
running in another terminal:

```sh
BASE_URL=http://127.0.0.1:3000 pnpm test:waitlist
BASE_URL=http://127.0.0.1:3000 pnpm test:auth
# Or include these cases in the full batch:
BASE_URL=http://127.0.0.1:3000 pnpm test:all
```

Targeted suites remain available:

```sh
pnpm test:pipeline
pnpm test:phase2c
pnpm test:ratelimit
pnpm test:diarisation
pnpm test:groq
pnpm test:cron

# Meeting recovery: retry attempt budgets and fresh upload URLs (DATABASE_URL)
pnpm test:retry
pnpm test:unit
```
