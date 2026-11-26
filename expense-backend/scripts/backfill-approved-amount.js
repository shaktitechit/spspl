/**
 * @fileoverview Migration script to backfill `approved_amount` for historical Expense Claims & Tour Advances.
 *
 * Usage:
 *   # Dry run (inspection only, no database writes):
 *   node expense-backend/scripts/backfill-approved-amount.js --dry-run
 *
 *   # Execute backfill:
 *   node expense-backend/scripts/backfill-approved-amount.js
 *
 *   # Force re-sync (even for records with existing approved_amount):
 *   node expense-backend/scripts/backfill-approved-amount.js --force
 *
 *   # Custom MongoDB connection:
 *   node expense-backend/scripts/backfill-approved-amount.js --mongo-uri="mongodb://localhost:27017/medica-opms"
 */

const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Locate root or local .env file
const envPaths = [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../.env.docker'),
];

for (const p of envPaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p });
    break;
  }
}

const mongoose = require('mongoose');
const { getModels, registerModels } = require('../src/data/mongoRegistry');

// Parse CLI flags
const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isForce = args.includes('--force');
const customUriArg = args.find((a) => a.startsWith('--mongo-uri='));
let mongoUri = customUriArg ? customUriArg.split('=')[1] : process.env.MONGODB_URI;

// If executing directly on host OS and host.docker.internal is used, fallback to 127.0.0.1
if (mongoUri && mongoUri.includes('host.docker.internal') && !fs.existsSync('/.dockerenv')) {
  mongoUri = mongoUri.replace('host.docker.internal', '127.0.0.1');
}

if (!mongoUri) {
  console.error('\x1b[31m[Error] MONGODB_URI not found. Please provide via .env or --mongo-uri="..."\x1b[0m');
  process.exit(1);
}

async function runBackfill() {
  console.log('\n============================================================');
  console.log('  MIGRATION: Backfill approved_amount on Claims & Advances');
  console.log('============================================================');
  console.log(` Mode:        ${isDryRun ? '\x1b[33mDRY-RUN (No changes will be written)\x1b[0m' : '\x1b[32mLIVE (Writing to database)\x1b[0m'}`);
  console.log(` Force:       ${isForce ? 'YES (Re-syncing all records)' : 'NO (Only backfilling missing/null approved_amount)'}`);
  console.log(` Mongo URI:   ${mongoUri.replace(/:([^:@]{3,})@/, ':****@')}`);
  console.log('------------------------------------------------------------\n');

  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(mongoUri, {
      retryWrites: true,
      w: 'majority',
    });
    console.log('\x1b[32m✔ Connected to MongoDB successfully.\x1b[0m\n');

    registerModels();
    const { WorkPlanExpense, WorkPlanTourAdvance } = getModels();

    // -------------------------------------------------------------
    // 1. Backfill WorkPlanExpense
    // -------------------------------------------------------------
    console.log('\x1b[36m[1/2] Processing Expense Claims (WorkPlanExpense)...\x1b[0m');

    const expenseQuery = isForce
      ? {}
      : {
          $or: [
            { approved_amount: { $exists: false } },
            { approved_amount: null },
          ],
        };

    const totalCandidateExpenses = await WorkPlanExpense.countDocuments(expenseQuery);
    console.log(`  Found ${totalCandidateExpenses} claim(s) eligible for inspection.`);

    let approvedClaimsUpdated = 0;
    let rejectedClaimsUpdated = 0;
    let pendingClaimsSkipped = 0;

    const expenseCursor = WorkPlanExpense.find(expenseQuery).cursor();

    const bulkExpenseOps = [];

    for await (const exp of expenseCursor) {
      if (exp.status === 'approved') {
        const approvedAmt = exp.amount || 0;
        approvedClaimsUpdated++;
        if (!isDryRun) {
          bulkExpenseOps.push({
            updateOne: {
              filter: { _id: exp._id },
              update: { $set: { approved_amount: approvedAmt } },
            },
          });
        }
      } else if (exp.status === 'rejected') {
        rejectedClaimsUpdated++;
        if (!isDryRun) {
          bulkExpenseOps.push({
            updateOne: {
              filter: { _id: exp._id },
              update: { $set: { approved_amount: 0 } },
            },
          });
        }
      } else {
        pendingClaimsSkipped++;
      }

      // Flush batch every 500 ops
      if (!isDryRun && bulkExpenseOps.length >= 500) {
        await WorkPlanExpense.bulkWrite(bulkExpenseOps);
        bulkExpenseOps.length = 0;
      }
    }

    if (!isDryRun && bulkExpenseOps.length > 0) {
      await WorkPlanExpense.bulkWrite(bulkExpenseOps);
      bulkExpenseOps.length = 0;
    }

    console.log(`  - Approved claims backfilled: ${approvedClaimsUpdated}`);
    console.log(`  - Rejected claims marked (₹0): ${rejectedClaimsUpdated}`);
    console.log(`  - Draft / Submitted claims left pending: ${pendingClaimsSkipped}\n`);

    // -------------------------------------------------------------
    // 2. Backfill WorkPlanTourAdvance
    // -------------------------------------------------------------
    console.log('\x1b[36m[2/2] Processing Tour Advances (WorkPlanTourAdvance)...\x1b[0m');

    const advanceQuery = isForce
      ? {}
      : {
          $or: [
            { approved_amount: { $exists: false } },
            { approved_amount: null },
          ],
        };

    const totalCandidateAdvances = await WorkPlanTourAdvance.countDocuments(advanceQuery);
    console.log(`  Found ${totalCandidateAdvances} advance(s) eligible for inspection.`);

    let approvedAdvancesUpdated = 0;
    let rejectedAdvancesUpdated = 0;
    let pendingAdvancesSkipped = 0;

    const advanceCursor = WorkPlanTourAdvance.find(advanceQuery).cursor();
    const bulkAdvanceOps = [];

    for await (const adv of advanceCursor) {
      if (['approved', 'disbursed', 'settled', 'recovered', 'refunded'].includes(adv.status)) {
        // If finance disbursed an amount, that represents the sanctioned amount; otherwise original amount
        const approvedAmt = adv.disbursed_amount > 0 ? adv.disbursed_amount : adv.amount;
        approvedAdvancesUpdated++;
        if (!isDryRun) {
          bulkAdvanceOps.push({
            updateOne: {
              filter: { _id: adv._id },
              update: { $set: { approved_amount: approvedAmt } },
            },
          });
        }
      } else if (adv.status === 'rejected') {
        rejectedAdvancesUpdated++;
        if (!isDryRun) {
          bulkAdvanceOps.push({
            updateOne: {
              filter: { _id: adv._id },
              update: { $set: { approved_amount: 0 } },
            },
          });
        }
      } else {
        pendingAdvancesSkipped++;
      }

      if (!isDryRun && bulkAdvanceOps.length >= 500) {
        await WorkPlanTourAdvance.bulkWrite(bulkAdvanceOps);
        bulkAdvanceOps.length = 0;
      }
    }

    if (!isDryRun && bulkAdvanceOps.length > 0) {
      await WorkPlanTourAdvance.bulkWrite(bulkAdvanceOps);
      bulkAdvanceOps.length = 0;
    }

    console.log(`  - Sanctioned/Disbursed advances backfilled: ${approvedAdvancesUpdated}`);
    console.log(`  - Rejected advances marked (₹0): ${rejectedAdvancesUpdated}`);
    console.log(`  - Pending advances left pending: ${pendingAdvancesSkipped}\n`);

    // -------------------------------------------------------------
    // Summary
    // -------------------------------------------------------------
    console.log('============================================================');
    console.log('  BACKFILL COMPLETED SUCCESSFULLY');
    console.log('============================================================');
    console.log(`  Total Claims Modified:   ${isDryRun ? 0 : approvedClaimsUpdated + rejectedClaimsUpdated} (Dry run count: ${approvedClaimsUpdated + rejectedClaimsUpdated})`);
    console.log(`  Total Advances Modified: ${isDryRun ? 0 : approvedAdvancesUpdated + rejectedAdvancesUpdated} (Dry run count: ${approvedAdvancesUpdated + rejectedAdvancesUpdated})`);
    console.log('============================================================\n');
  } catch (err) {
    console.error('\x1b[31m[Migration Failed]\x1b[0m', err);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log('Disconnected from MongoDB.');
  }
}

runBackfill();
