/**
 * Seed India party geography: Country -> States/UTs -> Districts -> Major + discovered Cities/Towns.
 *
 * Usage (from party-service/):
 *   node scripts/seed-india-party-geo.js
 *   DRY_RUN=1 node scripts/seed-india-party-geo.js
 *   DISCOVER_CITIES=0 node scripts/seed-india-party-geo.js
 *   SELF_TEST=1 node scripts/seed-india-party-geo.js
 *
 * Docker:
 *   docker compose exec party-service node scripts/seed-india-party-geo.js
 */
const fs = require('fs');
const path = require('path');
const { connectMongo } = require('./lib/connectMongo');
const {
  loadIndiaAliases,
  buildStateLookup,
  buildDistrictLookup,
  resolveCityDisplayName,
} = require('./lib/geoLookup');
const { normalizeGeoName } = require('../src/modules/parties/partyGeo.resolve');

const dryRun = String(process.env.DRY_RUN || '') === '1';
const discoverCities = String(process.env.DISCOVER_CITIES || '1') !== '0';
const reportDir = process.env.REPORT_DIR || path.join(__dirname, '../reports');

const stateNames = require('../src/data/indiaStatesAndUts.json');
const districtsByState = require('../src/data/indiaDistrictsByState.json');
const majorCitiesWithDistrict = require('../src/data/indiaMajorCitiesWithDistrict.json');

async function upsertCountry(PartyCountry) {
  let doc = await PartyCountry.findOne({
    name: /^india$/i,
    deletedAt: null,
  }).lean();
  if (doc) {
    if (!dryRun && !doc.iso_code) {
      await PartyCountry.updateOne({ _id: doc._id }, { $set: { iso_code: 'IN', is_active: true } });
    }
    return { id: String(doc._id), created: false };
  }
  if (dryRun) return { id: 'dry-run-india-id', created: true };
  const created = await PartyCountry.create({
    name: 'India',
    iso_code: 'IN',
    is_active: true,
  });
  return { id: String(created._id), created: true };
}

async function upsertState(PartyState, countryId, name) {
  const trimmed = String(name).trim();
  let doc = await PartyState.findOne({
    country: countryId,
    name: trimmed,
    deletedAt: null,
  }).lean();
  if (doc) return { id: String(doc._id), created: false, name: trimmed };
  if (dryRun) return { id: `dry-state-${normalizeGeoName(trimmed)}`, created: true, name: trimmed };
  try {
    const created = await PartyState.create({
      name: trimmed,
      country: countryId,
      is_active: true,
    });
    return { id: String(created._id), created: true, name: trimmed };
  } catch (err) {
    doc = await PartyState.findOne({ country: countryId, name: trimmed, deletedAt: null }).lean();
    if (doc) return { id: String(doc._id), created: false, name: trimmed };
    throw err;
  }
}

async function upsertDistrict(PartyDistrict, stateId, name) {
  const trimmed = String(name).trim();
  let doc = await PartyDistrict.findOne({
    state: stateId,
    name: trimmed,
    deletedAt: null,
  }).lean();
  if (doc) return { id: String(doc._id), created: false, name: trimmed };
  if (dryRun) return { id: `dry-dist-${stateId}-${normalizeGeoName(trimmed)}`, created: true, name: trimmed };
  try {
    const created = await PartyDistrict.create({
      name: trimmed,
      state: stateId,
      is_active: true,
    });
    return { id: String(created._id), created: true, name: trimmed };
  } catch (err) {
    doc = await PartyDistrict.findOne({ state: stateId, name: trimmed, deletedAt: null }).lean();
    if (doc) return { id: String(doc._id), created: false, name: trimmed };
    throw err;
  }
}

async function upsertCity(PartyCity, stateId, districtId, cityName, localityType = 'city') {
  const trimmed = String(cityName).trim();
  if (!trimmed) return { created: false, linked: false, skipped: true };

  // 1. Check exact match in district (if districtId provided)
  if (districtId) {
    const exactInDistrict = await PartyCity.findOne({
      district: districtId,
      name: trimmed,
      deletedAt: null,
    }).lean();
    if (exactInDistrict) return { created: false, linked: false, skipped: true };

    // 2. Check legacy unassigned city in same state and link it to this district
    const unassignedInState = await PartyCity.findOne({
      state: stateId,
      district: null,
      name: trimmed,
      deletedAt: null,
    }).lean();
    if (unassignedInState) {
      if (!dryRun) {
        await PartyCity.updateOne(
          { _id: unassignedInState._id },
          { $set: { district: districtId, locality_type: localityType || 'city' } }
        );
      }
      return { created: false, linked: true, skipped: false };
    }
  } else {
    const existing = await PartyCity.findOne({
      state: stateId,
      name: trimmed,
      deletedAt: null,
    }).lean();
    if (existing) return { created: false, linked: false, skipped: true };
  }

  if (dryRun) return { created: true, linked: false, skipped: false };

  try {
    await PartyCity.create({
      name: trimmed,
      state: stateId,
      district: districtId || null,
      locality_type: localityType || 'city',
      is_active: true,
    });
    return { created: true, linked: false, skipped: false };
  } catch (err) {
    const dup = await PartyCity.findOne({
      state: stateId,
      ...(districtId ? { district: districtId } : {}),
      name: trimmed,
      deletedAt: null,
    }).lean();
    if (dup) return { created: false, linked: false, skipped: true };
    throw err;
  }
}

function collectPartyGeoTuples(party) {
  const tuples = [];
  const b = party.billing_address || {};
  const s = party.shipping_address || {};
  const fallbackState = party.state || b.state || s.state || '';
  const fallbackDistrict = party.district || b.district || s.district || '';

  if (b.city && String(b.city).trim()) {
    tuples.push({
      stateText: b.state || fallbackState,
      districtText: b.district || fallbackDistrict,
      cityText: String(b.city).trim(),
    });
  }
  if (s.city && String(s.city).trim()) {
    tuples.push({
      stateText: s.state || fallbackState,
      districtText: s.district || fallbackDistrict,
      cityText: String(s.city).trim(),
    });
  }
  return tuples;
}

async function main() {
  const mongoose = await connectMongo();
  const { PartyCountry, PartyState, PartyDistrict, PartyCity, Party } =
    require('../src/data/mongoRegistry').getModels();
  const { states: stateAliases, districts: districtAliases, cities: cityAliases } = loadIndiaAliases();

  console.log(`[seed-india-geo] DRY_RUN=${dryRun} DISCOVER_CITIES=${discoverCities}`);

  const country = await upsertCountry(PartyCountry);
  console.log(`[seed-india-geo] Country India: ${country.created ? 'created' : 'exists'} id=${country.id}`);

  let statesCreated = 0;
  let statesSkipped = 0;
  /** @type {Map<string, string>} */
  const stateIdByName = new Map();

  for (const name of stateNames) {
    const res = await upsertState(PartyState, country.id, name);
    stateIdByName.set(res.name, res.id);
    if (res.created) statesCreated += 1;
    else statesSkipped += 1;
  }
  console.log(`[seed-india-geo] States: created=${statesCreated} skipped=${statesSkipped}`);

  let districtsCreated = 0;
  let districtsSkipped = 0;
  /** @type {Map<string, string>} key: "State|District" -> districtId */
  const districtIdByKey = new Map();

  for (const [stateName, districts] of Object.entries(districtsByState)) {
    const stateId = stateIdByName.get(stateName);
    if (!stateId) {
      console.warn(`[seed-india-geo] Districts: unknown state "${stateName}" — skip`);
      continue;
    }
    for (const districtName of districts) {
      const res = await upsertDistrict(PartyDistrict, stateId, districtName);
      districtIdByKey.set(`${stateName}|${res.name}`, res.id);
      if (res.created) districtsCreated += 1;
      else districtsSkipped += 1;
    }
  }
  console.log(`[seed-india-geo] Districts: created=${districtsCreated} skipped=${districtsSkipped}`);

  let citiesCreated = 0;
  let citiesLinked = 0;
  let citiesSkipped = 0;

  for (const entry of majorCitiesWithDistrict) {
    const stateId = stateIdByName.get(entry.state);
    const districtId = districtIdByKey.get(`${entry.state}|${entry.district}`) || null;
    if (!stateId) {
      console.warn(`[seed-india-geo] Major cities: unknown state "${entry.state}" — skip`);
      continue;
    }
    const res = await upsertCity(PartyCity, stateId, districtId, entry.name, entry.locality_type);
    if (res.created) citiesCreated += 1;
    else if (res.linked) citiesLinked += 1;
    else citiesSkipped += 1;
  }

  const unmatched = [];

  if (discoverCities && !dryRun) {
    const stateRows = await PartyState.find({ country: country.id, deletedAt: null }).lean();
    const stateIds = stateRows.map((s) => s._id);
    const districtRows = await PartyDistrict.find({ state: { $in: stateIds }, deletedAt: null }).lean();
    const stateLookup = buildStateLookup(stateRows, stateAliases);
    const districtLookup = buildDistrictLookup(districtRows, districtAliases);

    const parties = await Party.find({ deletedAt: null })
      .select('state district billing_address shipping_address')
      .lean();

    for (const party of parties) {
      for (const { stateText, districtText, cityText } of collectPartyGeoTuples(party)) {
        const stateHit = stateLookup.resolveStateText(stateText);
        if (!stateHit) {
          unmatched.push({ stateText, districtText, cityText, reason: 'state_unmatched' });
          continue;
        }
        const districtHit = districtText
          ? districtLookup.resolveDistrictText(stateHit._id, districtText)
          : null;
        const displayCity = resolveCityDisplayName(cityText, cityAliases);
        const res = await upsertCity(PartyCity, stateHit._id, districtHit?._id || null, displayCity, 'city');
        if (res.created) citiesCreated += 1;
        else if (res.linked) citiesLinked += 1;
        else citiesSkipped += 1;
      }
    }
  }

  console.log(
    `[seed-india-geo] Cities/Towns: created=${citiesCreated} linked_to_district=${citiesLinked} skipped=${citiesSkipped}`
  );

  // Report any legacy cities still lacking a district
  if (!dryRun) {
    const unassignedCities = await PartyCity.find({ district: null, deletedAt: null })
      .populate({ path: 'state', select: 'name' })
      .lean();
    if (unassignedCities.length > 0) {
      fs.mkdirSync(reportDir, { recursive: true });
      const csvLines = [
        'city_id,city_name,state_name\n',
        ...unassignedCities.map(
          (c) =>
            `"${c._id}","${String(c.name || '').replace(/"/g, '""')}","${String(c.state?.name || '').replace(/"/g, '""')}"\n`
        ),
      ];
      const missingPath = path.join(reportDir, 'cities-missing-district.csv');
      fs.writeFileSync(missingPath, csvLines.join(''));
      console.log(
        `[seed-india-geo] Legacy cities without district: ${unassignedCities.length} (report: ${missingPath})`
      );
    }
  }

  if (unmatched.length > 0) {
    fs.mkdirSync(reportDir, { recursive: true });
    const outPath = path.join(reportDir, 'seed-india-unmatched-city-pairs.json');
    if (!dryRun) {
      fs.writeFileSync(outPath, JSON.stringify(unmatched.slice(0, 5000), null, 2));
    }
    console.log(`[seed-india-geo] Unmatched city tuples: ${unmatched.length} (report: ${outPath})`);
  }

  if (String(process.env.SELF_TEST || '') === '1' && !dryRun) {
    const [stateCount, districtCount] = await Promise.all([
      PartyState.countDocuments({ country: country.id, deletedAt: null }),
      PartyDistrict.countDocuments({ deletedAt: null }),
    ]);
    if (stateCount < 36) {
      throw new Error(`SELF_TEST failed: expected >= 36 states, got ${stateCount}`);
    }
    if (districtCount < 700) {
      throw new Error(`SELF_TEST failed: expected >= 700 India districts, got ${districtCount}`);
    }
    console.log(`[seed-india-geo] SELF_TEST passed (states=${stateCount}, districts=${districtCount})`);
  }

  await mongoose.disconnect();
  console.log('[seed-india-geo] Done.');
}

main().catch((err) => {
  console.error('[seed-india-geo]', err);
  process.exit(1);
});
