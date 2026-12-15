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
- Clerk (email + password authentication)

## Local development

```sh
pnpm install
cp .env.example .env.local   # set DATABASE_URL and Clerk keys
pnpm db:generate             # generate migrations from db/schema.ts
pnpm db:migrate              # apply migrations
pnpm dev
```

### Clerk setup

The app uses [Clerk](https://clerk.com) for authentication. After copying
`.env.example` to `.env.local`, replace the placeholder values:

- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — the dev instance publishable key
- `CLERK_SECRET_KEY` — the dev instance secret key

The Amet Clerk application ID is `app_3NUHzbMZtLctLZuTTYvhlGtM4V7`. To pull
the keys into your local checkout:

```sh
npx -y clerk@latest auth login
npx -y clerk@latest init --app app_3NUHzbMZtLctLZuTTYvhlGtM4V7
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

The rate-limit key source depends on `TRUST_PROXY_HEADERS`:

- `true` — per-client keys from `X-Forwarded-For` / `X-Real-IP`. Only set this
  behind a proxy or platform that OVERWRITES `X-Forwarded-For` with the real
  client address (e.g. Vercel).
- unset/`false` — in development, client-sent forwarding headers are ignored
  and all direct traffic shares one bucket; in production the endpoint fails
  closed (503, with a one-time server-side setup error) until the flag is
  configured, rather than trusting spoofable headers or letting one client
  block a shared bucket for everyone.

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

With the app running and `DATABASE_URL` set. Either `pnpm dev`, or a
production server (`pnpm build && pnpm start`) with `TRUST_PROXY_HEADERS=true`
in `.env.local`:

```sh
pnpm test:waitlist   # integration (needs the running app) + unit tests
pnpm test:unit       # unit tests only, no app or database needed
```

Integration tests cover a valid submission (row verified in the DB), a blank
optional name (the untouched browser field), invalid email and over-length
name rejection, a duplicate indistinguishable from success, and rate
limiting. Unit tests cover the rate-limit key resolution: spoofed
`X-Forwarded-For` never changes the bucket, unconfigured production fails
closed, and trusted mode derives per-client keys.
