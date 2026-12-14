import { and, eq, sql } from "drizzle-orm";
import { getDb, closeDb } from "../db/client.js";
import { resources } from "../db/schema.js";
import { env } from "../lib/env.js";
import { ensurePdfFirstPage, optimizeFirstPage, MIN_PREVIEW_PDF_BYTES, MIN_READER_BYTES, prepareReaderPdf } from "../lib/pdfFirstPage.js";
import { publishCatalogSnapshot } from "../worker/jobs/driveSync.js";

async function main() {
  const id = process.argv[2];
  if (process.argv.length > 3 || (id && !/^[\w-]{1,128}$/.test(id))) throw new Error("Expected an optional resource ID");
  const db = getDb();
  const { FILES_ROOT } = env();
  const rows = await db.select({ id: resources.id, native: resources.native }).from(resources)
    .where(and(id ? eq(resources.id, id) : undefined, sql`${resources.native}->>'ext' = 'pdf'`)).orderBy(resources.id);
  let published = 0;
  let unavailable = 0;
  for (const row of rows) {
    const native = row.native;
    if (!native || native.bytes < MIN_PREVIEW_PDF_BYTES) continue;
    const metadataPatch: Partial<typeof native> = {};
    if (!native.preview) {
      const ready = await ensurePdfFirstPage(FILES_ROOT, row.id, native.hash, native.bytes).catch(() => false);
      if (ready) {
        metadataPatch.firstPage = true;
        const preview = await optimizeFirstPage(FILES_ROOT, row.id, native.hash).catch(() => null);
        if (preview) metadataPatch.preview = preview;
      } else unavailable++;
    }
    if ((id || !native.reader) && native.bytes >= MIN_READER_BYTES) {
      const reader = await prepareReaderPdf(FILES_ROOT, row.id, native.hash, native.bytes).catch(() => null);
      if (reader) metadataPatch.reader = reader;
      else unavailable++;
    }
    if (!Object.keys(metadataPatch).length) continue;
    const metadata = JSON.stringify(metadataPatch);
    const changed = await db.update(resources).set({
      native: sql`${resources.native} || ${metadata}::jsonb`,
    }).where(and(eq(resources.id, row.id), sql`${resources.native}->>'hash' = ${native.hash}`))
      .returning({ id: resources.id });
    published += changed.length;
  }
  await publishCatalogSnapshot(false);
  console.log(JSON.stringify({ published, unavailable }));
}

try {
  await main();
} finally {
  await closeDb();
}
