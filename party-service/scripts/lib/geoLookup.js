/**
 * In-memory geo lookup helpers for seed/backfill scripts.
 * Supports Country -> State -> District -> City / Town.
 */
const path = require('path');
const {
  normalizeGeoName,
  resolveStateAlias,
  resolveDistrictAlias,
} = require('../../src/modules/parties/partyGeo.resolve');

function loadIndiaAliases() {
  const file = path.join(__dirname, '../../src/data/indiaGeoAliases.json');
  // eslint-disable-next-line import/no-dynamic-require, global-require
  const raw = require(file);
  const states = {};
  if (raw.states && typeof raw.states === 'object') {
    for (const [k, v] of Object.entries(raw.states)) {
      states[normalizeGeoName(k)] = v;
    }
  }
  const districts = {};
  if (raw.districts && typeof raw.districts === 'object') {
    for (const [k, v] of Object.entries(raw.districts)) {
      districts[normalizeGeoName(k)] = v;
    }
  }
  const cities = {};
  if (raw.cities && typeof raw.cities === 'object') {
    for (const [k, v] of Object.entries(raw.cities)) {
      cities[normalizeGeoName(k)] = v;
    }
  }
  return { states, districts, cities };
}

function buildStateLookup(statesRows, stateAliases) {
  /** @type {Map<string, { _id: string, name: string }>} */
  const byNorm = new Map();

  for (const row of statesRows) {
    const entry = { _id: String(row._id), name: row.name };
    byNorm.set(normalizeGeoName(row.name), entry);
  }

  return {
    resolveStateText(rawState) {
      const canonical = resolveStateAlias(rawState, stateAliases);
      if (!canonical) return null;
      return byNorm.get(normalizeGeoName(canonical)) || null;
    },
  };
}

function buildDistrictLookup(districtRows, districtAliases) {
  /** @type {Map<string, Map<string, { _id: string, name: string, state: string }>>} */
  const byState = new Map();

  for (const row of districtRows) {
    const stateId = String(row.state?._id || row.state);
    if (!byState.has(stateId)) byState.set(stateId, new Map());
    byState.get(stateId).set(normalizeGeoName(row.name), {
      _id: String(row._id),
      name: row.name,
      state: stateId,
    });
  }

  return {
    resolveDistrictText(stateId, rawDistrict) {
      if (!stateId || !rawDistrict) return null;
      const map = byState.get(String(stateId));
      if (!map) return null;
      const norm = normalizeGeoName(rawDistrict);
      if (!norm) return null;
      const canonical = resolveDistrictAlias(rawDistrict, districtAliases);
      return (
        map.get(normalizeGeoName(canonical)) ||
        map.get(norm) ||
        null
      );
    },
  };
}

function buildCityLookup(citiesRows) {
  /** @type {Map<string, Map<string, { _id: string, name: string, state: string, district: string | null }>>} */
  const byDistrict = new Map();
  /** @type {Map<string, Map<string, { _id: string, name: string, state: string, district: string | null }>>} */
  const byState = new Map();

  for (const row of citiesRows) {
    const stateId = String(row.state?._id || row.state);
    const districtId = row.district ? String(row.district?._id || row.district) : null;
    const entry = {
      _id: String(row._id),
      name: row.name,
      state: stateId,
      district: districtId,
    };
    const norm = normalizeGeoName(row.name);
    if (districtId) {
      if (!byDistrict.has(districtId)) byDistrict.set(districtId, new Map());
      byDistrict.get(districtId).set(norm, entry);
    }
    if (!byState.has(stateId)) byState.set(stateId, new Map());
    if (!byState.get(stateId).has(norm)) {
      byState.get(stateId).set(norm, entry);
    }
  }

  return {
    resolveCityText(stateId, rawCity, cityAliases, districtId = null) {
      if (!rawCity) return null;
      const norm = normalizeGeoName(rawCity);
      if (!norm) return null;
      const aliasName = cityAliases?.[norm];
      const canonical = aliasName || String(rawCity).trim().replace(/\s+/g, ' ');
      const canonicalNorm = normalizeGeoName(canonical);

      if (districtId) {
        const dMap = byDistrict.get(String(districtId));
        if (dMap) {
          const hit = dMap.get(canonicalNorm) || dMap.get(norm);
          if (hit) return hit;
        }
      }

      if (stateId) {
        const sMap = byState.get(String(stateId));
        if (sMap) {
          return sMap.get(canonicalNorm) || sMap.get(norm) || null;
        }
      }
      return null;
    },
  };
}

function resolveCityDisplayName(rawCity, cityAliases) {
  const norm = normalizeGeoName(rawCity);
  if (!norm) return '';
  return cityAliases[norm] || String(rawCity).trim().replace(/\s+/g, ' ');
}

function resolveDistrictDisplayName(rawDistrict, districtAliases) {
  const norm = normalizeGeoName(rawDistrict);
  if (!norm) return '';
  return districtAliases[norm] || String(rawDistrict).trim().replace(/\s+/g, ' ');
}

module.exports = {
  loadIndiaAliases,
  buildStateLookup,
  buildDistrictLookup,
  buildCityLookup,
  resolveCityDisplayName,
  resolveDistrictDisplayName,
};
