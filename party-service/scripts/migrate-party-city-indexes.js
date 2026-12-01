/**
 * Migrate PartyCity MongoDB indexes from legacy unique { name: 1, state: 1 }
 * to district-aware partial unique indexes:
 *   1. { name: 1, district: 1 } unique where district is an ObjectId and deletedAt: null
 *   2. { name: 1, state: 1 }    unique where district: null and deletedAt: null
 *
 * Also ensures PartyDistrict partial unique index { name: 1, state: 1 } (deletedAt: null).
 *
 * Usage (from party-service/):
 *   DRY_RUN=1 node scripts/migrate-party-city-indexes.js
 *   node scripts/migrate-party-city-indexes.js
 */
const { connectMongo } = require('./lib/connectMongo');

const dryRun = String(process.env.DRY_RUN || '') === '1';

async function main() {
  const mongoose = await connectMongo();
  const { PartyCity, PartyDistrict } = require('../src/data/mongoRegistry').getModels();

  console.log(`[migrate-party-city-indexes] DRY_RUN=${dryRun}`);

  const cityCollection = PartyCity.collection;
  const existingIndexes = await cityCollection.indexes();
  console.log(
    '[migrate-party-city-indexes] Existing partycities indexes:',
    existingIndexes.map((i) => ({ name: i.name, key: i.key, unique: i.unique, partialFilterExpression: i.partialFilterExpression }))
  );

  for (const idx of existingIndexes) {
    const keys = Object.keys(idx.key || {});
    const isLegacyNameState =
      keys.length === 2 &&
      idx.key.name === 1 &&
      idx.key.state === 1 &&
      idx.unique === true &&
      !idx.partialFilterExpression;

    if (isLegacyNameState) {
      console.log(`[migrate-party-city-indexes] Dropping legacy index: ${idx.name}`);
      if (!dryRun) {
        await cityCollection.dropIndex(idx.name);
      }
    }
  }

  if (!dryRun) {
    await PartyCity.syncIndexes();
    await PartyDistrict.syncIndexes();
    console.log('[migrate-party-city-indexes] Synced PartyCity & PartyDistrict indexes');
  } else {
    console.log('[migrate-party-city-indexes] DRY_RUN=1 — skipped drop/sync');
  }

  await mongoose.disconnect();
  console.log('[migrate-party-city-indexes] Done.');
}

main().catch((err) => {
  console.error('[migrate-party-city-indexes]', err);
  process.exit(1);
});
