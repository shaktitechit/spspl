/**
 * Migrate PartyCountry & PartyState MongoDB indexes from legacy non-partial unique indexes
 * to soft-delete-aware partial unique indexes (deletedAt: null), matching PartyDistrict & PartyCity.
 *
 * Usage (from party-service/):
 *   DRY_RUN=1 node scripts/migrate-party-geo-indexes.js
 *   node scripts/migrate-party-geo-indexes.js
 */
const { connectMongo } = require('./lib/connectMongo');

const dryRun = String(process.env.DRY_RUN || '') === '1';

async function dropLegacyNonPartialUnique(collection, label, matcher) {
  const existing = await collection.indexes();
  console.log(
    `[migrate-party-geo-indexes] Existing ${label} indexes:`,
    existing.map((i) => ({
      name: i.name,
      key: i.key,
      unique: i.unique,
      partialFilterExpression: i.partialFilterExpression,
    }))
  );

  for (const idx of existing) {
    if (idx.unique === true && !idx.partialFilterExpression && matcher(idx.key || {})) {
      console.log(`[migrate-party-geo-indexes] Dropping legacy ${label} index: ${idx.name}`);
      if (!dryRun) {
        await collection.dropIndex(idx.name);
      }
    }
  }
}

async function main() {
  const mongoose = await connectMongo();
  const { PartyCountry, PartyState, PartyDistrict, PartyCity } =
    require('../src/data/mongoRegistry').getModels();

  console.log(`[migrate-party-geo-indexes] DRY_RUN=${dryRun}`);

  await dropLegacyNonPartialUnique(PartyCountry.collection, 'partycountries', (key) => {
    const keys = Object.keys(key);
    return keys.length === 1 && key.name === 1;
  });

  await dropLegacyNonPartialUnique(PartyState.collection, 'partystates', (key) => {
    const keys = Object.keys(key);
    return keys.length === 2 && key.name === 1 && key.country === 1;
  });

  await dropLegacyNonPartialUnique(PartyCity.collection, 'partycities', (key) => {
    const keys = Object.keys(key);
    return keys.length === 2 && key.name === 1 && key.state === 1;
  });

  if (!dryRun) {
    await PartyCountry.syncIndexes();
    await PartyState.syncIndexes();
    await PartyDistrict.syncIndexes();
    await PartyCity.syncIndexes();
    console.log(
      '[migrate-party-geo-indexes] Synced PartyCountry, PartyState, PartyDistrict, and PartyCity indexes'
    );
  } else {
    console.log('[migrate-party-geo-indexes] DRY_RUN=1 — skipped drop/sync');
  }

  await mongoose.disconnect();
  console.log('[migrate-party-geo-indexes] Done.');
}

main().catch((err) => {
  console.error('[migrate-party-geo-indexes]', err);
  process.exit(1);
});
