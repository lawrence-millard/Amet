import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";
import postgres from "postgres";

config({ path: ".env.local", quiet: true });
config({ quiet: true });

interface JournalEntry {
  tag: string;
  when: number;
}

const journalPath = resolve("drizzle/meta/_journal.json");
const journal = JSON.parse(readFileSync(journalPath, "utf8")) as {
  entries: JournalEntry[];
};

let previous = 0;
for (const entry of journal.entries) {
  if (!Number.isSafeInteger(entry.when) || entry.when <= previous || entry.when > Date.now()) {
    throw new Error(`Invalid chronological timestamp for ${entry.tag}; repair the journal first`);
  }
  previous = entry.when;
}

async function repair() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required");

  const sql = postgres(connectionString, { max: 1 });

  try {
    await sql.begin(async (transaction) => {
      const rows = await transaction`
        SELECT hash, created_at FROM "drizzle"."__drizzle_migrations"
      `;
      const appliedByHash = new Map(rows.map((row) => [row.hash, row.created_at]));
      let repaired = 0;

      for (const entry of journal.entries) {
        const migrationPath = resolve("drizzle", `${entry.tag}.sql`);
        const query = readFileSync(migrationPath, "utf8");
        const hash = createHash("sha256").update(query).digest("hex");
        const recorded = appliedByHash.get(hash);

        if (recorded !== undefined && Number(recorded) !== entry.when) {
          await transaction`
            UPDATE "drizzle"."__drizzle_migrations"
            SET created_at = ${entry.when}
            WHERE hash = ${hash}
          `;
          repaired += 1;
          console.log(`${entry.tag}: aligned the recorded timestamp with the journal`);
        }
      }

      console.log(`Migration journal repair complete: ${repaired} row(s) updated.`);
    });
  } finally {
    await sql.end();
  }
}

repair().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
