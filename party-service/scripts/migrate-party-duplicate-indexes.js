/**
 * Audit existing Party duplicates, backfill `party_name_normalized` and `normalized_phones`,
 * and migrate `gst_no` index to a soft-delete-aware partial unique index.
 *
 * Usage (from party-service/):
 *   DRY_RUN=1 node scripts/migrate-party-duplicate-indexes.js
 *   node scripts/migrate-party-duplicate-indexes.js --apply
 */
const fs = require('fs');
const path = require('path');
const { connectMongo } = require('./lib/connectMongo');
const { buildDuplicateFields } = require('../src/modules/parties/partyDuplicate.util');

const apply = process.argv.includes('--apply') && String(process.env.DRY_RUN || '') !== '1';

async function main() {
  const mongoose = await connectMongo();
  const { Party } = require('../src/data/mongoRegistry').getModels();

  console.log(`[migrate-party-duplicate-indexes] mode=${apply ? 'APPLY' : 'DRY_RUN'}`);

  const allDocs = await Party.find({})
    .setOptions({ includeDeleted: true })
    .select('_id party_name gst_no mobile contacts deletedAt party_name_normalized normalized_phones')
    .lean();

  const gstMap = new Map();
  const nameMap = new Map();
  const phoneMap = new Map();
  const bulkOps = [];

  for (const doc of allDocs) {
    const derived = buildDuplicateFields(doc);
    if (
      doc.party_name_normalized !== derived.party_name_normalized ||
      JSON.stringify(doc.normalized_phones || []) !== JSON.stringify(derived.normalized_phones)
    ) {
      bulkOps.push({
        updateOne: {
          filter: { _id: doc._id },
          update: {
            $set: {
              party_name_normalized: derived.party_name_normalized,
              normalized_phones: derived.normalized_phones,
              ...(derived.gst_no !== (doc.gst_no || '') ? { gst_no: derived.gst_no } : {}),
            },
          },
        },
      });
    }

    if (doc.deletedAt != null) continue;

    if (derived.gst_no) {
      const list = gstMap.get(derived.gst_no) || [];
      list.push({ _id: String(doc._id), party_name: doc.party_name, gst_no: derived.gst_no });
      gstMap.set(derived.gst_no, list);
    }
    if (derived.party_name_normalized) {
      const list = nameMap.get(derived.party_name_normalized) || [];
      list.push({ _id: String(doc._id), party_name: doc.party_name });
      nameMap.set(derived.party_name_normalized, list);
    }
    for (const p of derived.normalized_phones) {
      const list = phoneMap.get(p) || [];
      list.push({ _id: String(doc._id), party_name: doc.party_name, phone: p });
      phoneMap.set(p, list);
    }
  }

  const gstDuplicates = [...gstMap.entries()].filter(([, v]) => v.length > 1);
  const nameDuplicates = [...nameMap.entries()].filter(([, v]) => v.length > 1);
  const phoneDuplicates = [...phoneMap.entries()].filter(([, v]) => v.length > 1);

  const report = {
    totalParties: allDocs.length,
    pendingBackfillCount: bulkOps.length,
    activeGstDuplicateGroups: gstDuplicates.length,
    activeNameDuplicateGroups: nameDuplicates.length,
    activePhoneDuplicateGroups: phoneDuplicates.length,
    gstDuplicates: gstDuplicates.map(([gst, rows]) => ({ gst, rows })),
    nameDuplicates: nameDuplicates.map(([name, rows]) => ({ name, rows })),
    phoneDuplicates: phoneDuplicates.map(([phone, rows]) => ({ phone, rows })),
  };

  const reportPath = path.join(__dirname, '../reports/party-duplicate-audit.json');
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log(`[migrate-party-duplicate-indexes] Audit written to ${reportPath}`);
  console.log(
    `[migrate-party-duplicate-indexes] Backfill needed=${bulkOps.length}, GST dup groups=${gstDuplicates.length}, Name dup groups=${nameDuplicates.length}, Phone dup groups=${phoneDuplicates.length}`
  );

  if (apply) {
    if (bulkOps.length > 0) {
      await Party.bulkWrite(bulkOps);
      console.log(`[migrate-party-duplicate-indexes] Backfilled ${bulkOps.length} party documents.`);
    }

    if (gstDuplicates.length > 0) {
      console.error(
        `[migrate-party-duplicate-indexes] Cannot create unique gst_no index while ${gstDuplicates.length} active duplicate GSTIN groups exist. Resolve them using ${reportPath} and re-run --apply.`
      );
      process.exitCode = 1;
    } else {
      const indexes = await Party.collection.indexes();
      const legacyGst = indexes.find((idx) => idx.key && idx.key.gst_no === 1 && !idx.unique);
      if (legacyGst) {
        await Party.collection.dropIndex(legacyGst.name);
        console.log(`[migrate-party-duplicate-indexes] Dropped legacy index ${legacyGst.name}`);
      }
      await Party.syncIndexes();
      console.log('[migrate-party-duplicate-indexes] Synced Party indexes (partial unique gst_no active).');
    }
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error('[migrate-party-duplicate-indexes]', err);
  process.exit(1);
});
