/**
 * @fileoverview Party geography ID resolution + name normalization (API + scripts).
 * Hierarchy: Country -> State -> District -> City / Town
 */
const { getModels } = require('../../data/mongoRegistry');
const { ApiError } = require('../../utils/ApiError');

function normalizeGeoName(value) {
  if (value == null) return '';
  return String(value)
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\.$/, '')
    .toLowerCase();
}

/**
 * @param {Record<string, string>|undefined} stateAliases map: normalized alias -> canonical state name
 */
function resolveStateAlias(rawState, stateAliases) {
  const norm = normalizeGeoName(rawState);
  if (!norm) return '';
  if (stateAliases && stateAliases[norm]) return stateAliases[norm];
  return String(rawState).trim().replace(/\s+/g, ' ');
}

/**
 * @param {Record<string, string>|undefined} districtAliases map: normalized alias -> canonical district name
 */
function resolveDistrictAlias(rawDistrict, districtAliases) {
  const norm = normalizeGeoName(rawDistrict);
  if (!norm) return '';
  if (districtAliases && districtAliases[norm]) return districtAliases[norm];
  return String(rawDistrict).trim().replace(/\s+/g, ' ');
}

function isIndiaCountryText(value) {
  const n = normalizeGeoName(value);
  if (!n) return true;
  return n === 'india' || n === 'in' || n === 'bharat';
}

async function resolvePartyGeoFields(body) {
  const { PartyCountry, PartyState, PartyDistrict, PartyCity } = getModels();

  let countryId =
    body.country_id != null && body.country_id !== '' ? String(body.country_id) : null;
  let stateId = body.state_id != null && body.state_id !== '' ? String(body.state_id) : null;
  let districtId =
    body.district_id != null && body.district_id !== '' ? String(body.district_id) : null;
  let cityId = body.city_id != null && body.city_id !== '' ? String(body.city_id) : null;

  let cityDoc = null;
  let districtDoc = null;
  let stateDoc = null;
  let countryDoc = null;

  if (cityId) {
    cityDoc = await PartyCity.findOne({ _id: cityId, deletedAt: null }).lean();
    if (!cityDoc) throw new ApiError(400, 'Invalid city_id');
    const cityDistrictId = cityDoc.district ? String(cityDoc.district) : null;
    const cityStateId = cityDoc.state ? String(cityDoc.state) : null;

    if (cityDistrictId) {
      if (districtId && districtId !== cityDistrictId) {
        throw new ApiError(400, 'city_id does not belong to district_id');
      }
      districtId = cityDistrictId;
    }
    if (cityStateId) {
      if (stateId && stateId !== cityStateId) {
        throw new ApiError(400, 'city_id does not belong to state_id');
      }
      stateId = cityStateId;
    }
  }

  if (districtId) {
    districtDoc = await PartyDistrict.findOne({ _id: districtId, deletedAt: null }).lean();
    if (!districtDoc) throw new ApiError(400, 'Invalid district_id');
    const distStateId = String(districtDoc.state);
    if (stateId && stateId !== distStateId) {
      throw new ApiError(400, 'district_id does not belong to state_id');
    }
    stateId = distStateId;
    body.district = districtDoc.name;
  }

  if (stateId) {
    stateDoc = await PartyState.findOne({ _id: stateId, deletedAt: null }).lean();
    if (!stateDoc) throw new ApiError(400, 'Invalid state_id');
    const stCountryId = String(stateDoc.country);
    if (countryId && countryId !== stCountryId) {
      throw new ApiError(400, 'state_id does not belong to country_id');
    }
    countryId = stCountryId;
    body.state = stateDoc.name;
  }

  if (countryId) {
    countryDoc = await PartyCountry.findOne({ _id: countryId, deletedAt: null }).lean();
    if (!countryDoc) throw new ApiError(400, 'Invalid country_id');
  }

  body.country_id = countryId || null;
  body.state_id = stateId || null;
  body.district_id = districtId || null;
  body.city_id = cityId || null;

  if (countryDoc?.name) {
    if (body.billing_address && typeof body.billing_address === 'object') {
      body.billing_address.country = countryDoc.name;
    }
    if (body.shipping_address && typeof body.shipping_address === 'object') {
      body.shipping_address.country = countryDoc.name;
    }
  }

  if (stateDoc?.name) {
    if (body.billing_address && typeof body.billing_address === 'object') {
      body.billing_address.state = stateDoc.name;
    }
    if (body.shipping_address && typeof body.shipping_address === 'object') {
      body.shipping_address.state = stateDoc.name;
    }
  }

  if (districtDoc?.name) {
    if (body.billing_address && typeof body.billing_address === 'object') {
      body.billing_address.district = districtDoc.name;
    }
    if (body.shipping_address && typeof body.shipping_address === 'object') {
      body.shipping_address.district = districtDoc.name;
    }
  }

  if (cityDoc?.name) {
    if (body.billing_address && typeof body.billing_address === 'object') {
      body.billing_address.city = cityDoc.name;
    }
    if (body.shipping_address && typeof body.shipping_address === 'object') {
      body.shipping_address.city = cityDoc.name;
    }
  }

  return body;
}

module.exports = {
  normalizeGeoName,
  resolveStateAlias,
  resolveDistrictAlias,
  isIndiaCountryText,
  resolvePartyGeoFields,
};
