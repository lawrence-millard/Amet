// Capture the real integration setting before giving eagerly imported database
// modules a non-connecting placeholder. Skipped tests never issue a query.
export const connectionString = process.env.DATABASE_URL;
export const skipDb = !connectionString;

if (!connectionString) {
  process.env.DATABASE_URL = "postgresql://127.0.0.1:5432/amet";
}

// Tests claim jobs explicitly; a background worker would race them and keep the
// process alive after the assertions finish.
process.env.CRON_SECRET ??= "test-cron-secret";
