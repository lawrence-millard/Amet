# Amet

Amet turns conversations into searchable knowledge and actionable outcomes.
This repository currently contains the Phase 1 landing page: marketing page,
FAQ, privacy/terms placeholders, and a working waitlist API backed by
PostgreSQL.

Amet is in development and not yet available.

## Stack

- Next.js 15 (App Router) with TypeScript
- Tailwind CSS 4
- Drizzle ORM with PostgreSQL (postgres-js driver)

## Local development

```sh
pnpm install
cp .env.example .env.local   # set DATABASE_URL
pnpm db:generate             # generate migrations from db/schema.ts
pnpm db:migrate              # apply migrations
pnpm dev
```

A quick local database via Docker:

```sh
docker run -d --name amet-pg \
  -e POSTGRES_USER=amet -e POSTGRES_PASSWORD=localdev -e POSTGRES_DB=amet \
  -p 127.0.0.1:5432:5432 postgres:17
```

Then set `DATABASE_URL=postgresql://amet:localdev@127.0.0.1:5432/amet`.

## Waitlist API

`POST /api/waitlist` — public, rate-limited to 5 requests per minute per IP.

Client `X-Forwarded-For` values are ignored unless `TRUST_PROXY_HEADERS=true`
is set, which must only be done behind a proxy or platform that overwrites
that header with the real client address (e.g. Vercel). Without the flag, all
directly-connected traffic shares a single rate-limit bucket.

Body: `{ "email": string, "name"?: string, "source"?: string }`

Responses:

- `200` — accepted. A duplicate email returns exactly the same response, so
  the waitlist cannot be probed for existing addresses.
- `400` — invalid email, name, or body.
- `429` — rate limited.
- `500` — unexpected server error (details logged server-side only).

Entries are stored in `waitlist_entries` (`id`, `email` unique, `name`
nullable, `source`, `created_at`).

## Tests

With the app running (`pnpm build && pnpm start`) and `DATABASE_URL` set:

```sh
pnpm test:waitlist
```

Covers valid submission (including the stored row), invalid email rejection,
duplicate indistinguishable from success, and per-IP rate limiting.
