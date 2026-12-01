#!/usr/bin/env node
/**
 * One-time idempotent MongoDB cleanup for removing the ProductSubgroup module.
 *
 * Usage (from product-service/):
 *   node scripts/cleanup-product-subgroups.js --dry-run
 *   node scripts/cleanup-product-subgroups.js --execute
 *   node scripts/cleanup-product-subgroups.js --execute --drop-collection
 *
 * What it does:
 * 1. Finds any active `productsubgroups` documents with `show_in_unbilled_order_list === false`
 *    and propagates `show_in_unbilled_order_list: false` to active `products` referencing them
 *    where the product's own flag is null/undefined (preserving current Unbilled Orders behavior).
 * 2. Drops any legacy indexes on `products` referencing `product_subgroup`.
 * 3. Unsets `product_subgroup` on `products`.
 * 4. (Only with --drop-collection) Drops the `productsubgroups` collection.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const { MONGODB_URI, MONGODB_LOOKUP_FAMILY } = require('../src/config/env');

const args = new Set(process.argv.slice(2));
const execute = args.has('--execute');
const dropCollection = args.has('--drop-collection');
const dryRun = !execute || args.has('--dry-run');

async function main() {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI (or MONGO_URI / DATABASE_URL) is required');
  }

  console.log(`[cleanup] Mode: ${dryRun ? 'DRY RUN (no writes)' : 'EXECUTE'}`);
  const opts = MONGODB_LOOKUP_FAMILY ? { family: MONGODB_LOOKUP_FAMILY } : {};
  await mongoose.connect(MONGODB_URI, opts);

  const db = mongoose.connection.db;
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const colNames = new Set(collections.map((c) => c.name));

  const productsCol = db.collection('products');
  const hasSubgroupsCol = colNames.has('productsubgroups');

  // 1. Preserve unbilled-order exclusion from hidden subgroups onto products with inherited (null) flag
  if (hasSubgroupsCol) {
    const subgroupsCol = db.collection('productsubgroups');
    const hiddenSubgroups = await subgroupsCol
      .find({ deletedAt: null, show_in_unbilled_order_list: false })
      .project({ _id: 1, name: 1 })
      .toArray();

    console.log(`[cleanup] Found ${hiddenSubgroups.length} hidden subgroup(s).`);

    if (hiddenSubgroups.length > 0) {
      const hiddenIds = hiddenSubgroups.map((s) => s._id);
      const hiddenIdStrings = hiddenSubgroups.map((s) => String(s._id));
      const hiddenNames = hiddenSubgroups.map((s) => s.name).filter(Boolean);

      const filter = {
        deletedAt: null,
        product_subgroup: { $in: [...hiddenIds, ...hiddenIdStrings, ...hiddenNames] },
        $or: [
          { show_in_unbilled_order_list: null },
          { show_in_unbilled_order_list: { $exists: false } },
        ],
      };

      const affectedCount = await productsCol.countDocuments(filter);
      console.log(
        `[cleanup] Products inheriting show_in_unbilled_order_list=false from hidden subgroups: ${affectedCount}`,
      );

      if (!dryRun && affectedCount > 0) {
        const res = await productsCol.updateMany(filter, {
          $set: { show_in_unbilled_order_list: false },
        });
        console.log(`[cleanup] Propagated exclusion flag to ${res.modifiedCount} product(s).`);
      }
    }
  } else {
    console.log('[cleanup] Collection "productsubgroups" does not exist; skipping visibility propagation.');
  }

  // 2. Drop legacy indexes referencing product_subgroup
  if (colNames.has('products')) {
    const indexes = await productsCol.indexes();
    for (const idx of indexes) {
      const keys = Object.keys(idx.key || {});
      if (keys.includes('product_subgroup')) {
        console.log(`[cleanup] Legacy index on products: ${idx.name}`);
        if (!dryRun) {
          await productsCol.dropIndex(idx.name);
          console.log(`[cleanup] Dropped index: ${idx.name}`);
        }
      }
    }

    // 3. Unset product_subgroup on products
    const withSubgroupCount = await productsCol.countDocuments({
      product_subgroup: { $exists: true },
    });
    console.log(`[cleanup] Products containing "product_subgroup" field: ${withSubgroupCount}`);

    if (!dryRun && withSubgroupCount > 0) {
      const res = await productsCol.updateMany(
        { product_subgroup: { $exists: true } },
        { $unset: { product_subgroup: '' } },
      );
      console.log(`[cleanup] Unset product_subgroup on ${res.modifiedCount} product(s).`);
    }
  }

  // 4. Optionally drop productsubgroups collection
  if (hasSubgroupsCol) {
    const subCount = await db.collection('productsubgroups').countDocuments({});
    console.log(`[cleanup] Documents in "productsubgroups": ${subCount}`);
    if (dropCollection) {
      if (dryRun) {
        console.log('[cleanup] Would drop collection "productsubgroups" (re-run with --execute --drop-collection).');
      } else {
        await db.collection('productsubgroups').drop();
        console.log('[cleanup] Dropped collection "productsubgroups".');
      }
    } else {
      console.log('[cleanup] Leaving "productsubgroups" collection intact (pass --drop-collection to drop).');
    }
  }

  await mongoose.disconnect();
  console.log('[cleanup] Done.');
}

main().catch((err) => {
  console.error('[cleanup] Failed:', err);
  process.exit(1);
});
