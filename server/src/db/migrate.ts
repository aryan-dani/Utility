import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { getPool, closeDb } from "./client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Reserved for the Utility schema migrator in this database.
const MIGRATION_LOCK = 87624011;

async function main() {
  const pool = getPool(0);
  const client = await pool.connect();
  try {
    const lock = await client.query("SELECT pg_try_advisory_lock($1) AS acquired", [MIGRATION_LOCK]);
    if (!lock.rows[0]?.acquired) throw new Error("Another schema migration is running");

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS sha256 text;
    `);

    const dir = join(__dirname, "migrations");
    const files = readdirSync(dir).filter((file) => file.endsWith(".sql")).sort();
    for (const file of files) {
      const sql = readFileSync(join(dir, file), "utf8").replace(/\r\n/g, "\n");
      const sha256 = createHash("sha256").update(sql).digest("hex");
      const { rows } = await client.query("SELECT sha256 FROM schema_migrations WHERE id = $1", [file]);
      if (rows[0]) {
        const previous = rows[0].sha256;
        if (previous && previous !== sha256) throw new Error(`Applied migration changed: ${file}`);
        // Existing deployments predate checksums. Record the current file as the baseline.
        if (!previous) await client.query("UPDATE schema_migrations SET sha256 = $2 WHERE id = $1", [file, sha256]);
        console.log(`skip ${file}`);
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (id, sha256) VALUES ($1, $2)", [file, sha256]);
        await client.query("COMMIT");
        console.log(`applied ${file}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    // Close the session to release the advisory lock even if a query failed.
    client.release(true);
  }
}

main()
  .then(() => closeDb())
  .then(() => process.exit(0))
  .catch(async (err) => {
    console.error(err);
    await closeDb();
    process.exit(1);
  });
