import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

// Serverless-safe connection settings: each invocation opens a small pool and
// closes it, nothing assumes a socket survives to the next request. A pooled
// connection string (Neon/PgBouncer in transaction mode, "-pooler" host) cannot
// carry prepared statements, so those are disabled for pooled URLs.
const serverless = process.env.VERCEL === "1" || process.env.NODE_ENV === "production";
const pooled = /-pooler\./.test(connectionString);

const client = postgres(connectionString, {
  max: serverless ? 1 : 5,
  idle_timeout: 20,
  connect_timeout: 10,
  prepare: !pooled,
});
export const db = drizzle(client, { schema });

export { schema };
