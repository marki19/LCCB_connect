/**
 * One-time backfill script to generate WebP previews (sharp page 1 + blurred
 * pages 2-3) for existing PDF attachments in `post_attachments`.
 *
 * Usage: node backend/scripts/backfillPdfPreviews.js
 */
require("dotenv").config();
const db = require("../db");
const objectStorage = require("../services/objectStorage");
const { generatePdfPreviews } = require("../services/pdfPreviewService");

async function main() {
  if (!objectStorage.isConfigured()) {
    console.error("Object storage is not configured; cannot backfill previews.");
    process.exit(1);
  }

  const { rows } = await db.query(
    `SELECT id, storage_key, file_name
       FROM public.post_attachments
      WHERE mime_type = 'application/pdf'
        AND (
          preview_keys IS NULL
          OR jsonb_array_length(preview_keys) = 0
          OR jsonb_array_length(preview_keys) < LEAST(COALESCE(page_count, 100), 100)
          OR jsonb_array_length(preview_keys) <= 5
        )
      ORDER BY created_at DESC`
  );

  console.log(`Found ${rows.length} PDF attachment(s) without previews.`);
  let ok = 0;
  let failed = 0;

  for (const row of rows) {
    try {
      const url = objectStorage.presignGet(row.storage_key);
      const res = await fetch(url);
      if (!res.ok) {
        console.warn(`Skipping ${row.storage_key}: HTTP ${res.status}`);
        failed++;
        continue;
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      const { previewKeys, pageCount } = await generatePdfPreviews(buffer, row.storage_key);

      await db.query(
        `UPDATE public.post_attachments
            SET preview_keys = $1::jsonb,
                page_count = $2
          WHERE id = $3::uuid`,
        [JSON.stringify(previewKeys), pageCount, row.id]
      );
      ok++;
      console.log(`[ok] ${row.file_name} (${pageCount} pages, ${previewKeys.length} previews)`);
    } catch (err) {
      failed++;
      console.warn(`[fail] ${row.storage_key}:`, err?.message || err);
    }
  }

  console.log(`Backfill complete: ${ok} succeeded, ${failed} failed.`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
