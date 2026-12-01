#!/usr/bin/env node
/**
 * One-time migration: copy historical Product.sku values into Product.hsn_code.
 *
 * Safe & idempotent by default:
 *   - Only copies when `hsn_code` is missing/null/blank (use --overwrite to replace existing hsn_code).
 *   - Keeps legacy `sku` untouched (use --clear-sku to unset `sku` after copying).
 *   - Drops legacy unique `sku` index & ensures non-unique `hsn_code` index before writing.
 *
 * Usage (inside running Docker container — `/app/src` is bind-mounted in dev):
 *   docker compose exec product-service node src/scripts/migrate-sku-to-hsn.js --dry-run
 *   docker compose exec product-service node src/scripts/migrate-sku-to-hsn.js
 *
 * Optional flags:
 *   --dry-run    Preview changes without writing to MongoDB
 *   --overwrite  Overwrite existing non-empty hsn_code values
 *   --clear-sku  Unset legacy sku after copying to hsn_code
 */

const fs = require('fs');
const path = require('path');

// Load .env files only if dotenv is available and env files exist (container already injects env via env_file)
try {
  const dotenv = require('dotenv');
  const envCandidates = [
    path.resolve(__dirname, '..', '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];
  for (const envPath of envCandidates) {
    if (fs.existsSync(envPath)) {
      dotenv.config({ path: envPath });
    }
  }
} catch {
  // dotenv not installed locally — rely on process.env
}

const mongoose = require('mongoose');
const { MONGODB_URI, MONGODB_LOOKUP_FAMILY } = require('../config/env');
const { getModels } = require('../data/mongoRegistry');
const { bootstrapProductIndexes } = require('../modules/products/product.bootstrap');

const args = new Set(process.argv.slice(2));
const DRY_RUN = args.has('--dry-run');
const OVERWRITE = args.has('--overwrite');
const CLEAR_SKU = args.has('--clear-sku');
const BATCH_SIZE = 500;

async function main() {
  if (!MONGODB_URI) {
    throw new Error(
      'MONGODB_URI is not set. Pass MONGODB_URI in the environment or configure product-service/.env.'
    );
  }

  const connectOpts = {};
  if (MONGODB_LOOKUP_FAMILY) connectOpts.family = MONGODB_LOOKUP_FAMILY;

  await mongoose.connect(MONGODB_URI, connectOpts);
  const { Product } = getModels();
  const col = Product.collection;

  if (!DRY_RUN) {
    await bootstrapProductIndexes();
  }

  const cursor = col.find(
    { sku: { $type: 'string', $ne: '' } },
    { projection: { _id: 1, product_name: 1, sku: 1, hsn_code: 1, deletedAt: 1 } }
  );

  let scanned = 0;
  let skippedBlankSku = 0;
  let skippedAlreadyHasHsn = 0;
  let eligible = 0;
  let modified = 0;
  const sample = [];
  let ops = [];

  async function flush() {
    if (!ops.length) return;
    if (!DRY_RUN) {
      const res = await col.bulkWrite(ops, { ordered: false });
      modified += res.modifiedCount || 0;
    }
    ops = [];
  }

  for await (const doc of cursor) {
    scanned += 1;
    const normalizedHsn = String(doc.sku || '').trim().toUpperCase();
    if (!normalizedHsn) {
      skippedBlankSku += 1;
      continue;
    }

    const existingHsn = typeof doc.hsn_code === 'string' ? doc.hsn_code.trim() : '';
    if (existingHsn && !OVERWRITE) {
      skippedAlreadyHasHsn += 1;
      continue;
    }

    eligible += 1;
    if (sample.length < 15) {
      sample.push({
        _id: String(doc._id),
        product_name: doc.product_name || '',
        from_sku: doc.sku,
        previous_hsn_code: existingHsn || null,
        new_hsn_code: normalizedHsn,
        deleted: Boolean(doc.deletedAt),
      });
    }

    const updateDoc = { $set: { hsn_code: normalizedHsn } };
    if (CLEAR_SKU) {
      updateDoc.$unset = { sku: '' };
    }

    ops.push({
      updateOne: {
        filter: { _id: doc._id },
        update: updateDoc,
      },
    });

    if (ops.length >= BATCH_SIZE) {
      await flush();
    }
  }

  await flush();

  console.log(
    JSON.stringify(
      {
        mode: DRY_RUN ? 'dry-run' : 'live',
        options: { overwrite: OVERWRITE, clearSku: CLEAR_SKU },
        scannedWithSku: scanned,
        skippedBlankSku,
        skippedAlreadyHasHsn,
        eligibleToMigrate: eligible,
        modifiedCount: DRY_RUN ? 0 : modified,
        sample,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('[migrate-sku-to-hsn] Failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });
