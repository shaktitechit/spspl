/**
 * Migrate PartyCountry, PartyState, PartyDistrict & PartyCity MongoDB indexes
 * from legacy non-partial unique indexes to soft-delete-aware partial unique indexes (deletedAt: null).
 *
 * Usage (from party-service/):
 *   DRY_RUN=1 node scripts/migrate-party-geo-indexes.js
 *   node scripts/migrate-party-geo-indexes.js
 */
const { connectMongo } = require('./lib/connectMongo');
const { ensurePartyGeoIndexes } = require('../src/modules/parties/partyGeoBulk.util');

const dryRun = String(process.env.DRY_RUN || '') === '1';

async function main() {
  const mongoose = await connectMongo();
  const models = require('../src/data/mongoRegistry').getModels();

  console.log(`[migrate-party-geo-indexes] DRY_RUN=${dryRun}`);
  await ensurePartyGeoIndexes(models, { dryRun });

  await mongoose.disconnect();
  console.log('[migrate-party-geo-indexes] Done.');
}

main().catch((err) => {
  console.error('[migrate-party-geo-indexes]', err);
  process.exit(1);
});
