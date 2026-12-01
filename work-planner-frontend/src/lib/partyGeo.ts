/** Client-side party geography helpers (match party-service normalization).
 * Hierarchy: Country -> State -> District -> City / Town
 */

export type PartyGeoCountry = { _id: string; name: string; iso_code?: string };
export type PartyGeoState = {
  _id: string;
  name: string;
  country?: string | { _id?: string; name?: string };
};
export type PartyGeoDistrict = {
  _id: string;
  name: string;
  code?: string;
  state?: string | { _id?: string; name?: string; country?: string | { _id?: string; name?: string } };
};
export type PartyGeoCity = {
  _id: string;
  name: string;
  locality_type?: "city" | "town" | "other";
  state?: string | { _id?: string; name?: string; country?: string | { _id?: string; name?: string } };
  district?: string | { _id?: string; name?: string } | null;
};

export type PartyGeoCatalog = {
  countries: PartyGeoCountry[];
  states: PartyGeoState[];
  districts: PartyGeoDistrict[];
  cities: PartyGeoCity[];
};

export type PartyGeoTextInput = {
  country?: string;
  state?: string;
  district?: string;
  city?: string;
};

export type PartyGeoIds = {
  country_id?: string | null;
  state_id?: string | null;
  district_id?: string | null;
  city_id?: string | null;
  state?: string;
  district?: string;
};

const STATE_ALIASES: Record<string, string> = {
  orissa: "Odisha",
  uttaranchal: "Uttarakhand",
  tamilnadu: "Tamil Nadu",
  "nct of delhi": "Delhi",
  "new delhi": "Delhi",
  up: "Uttar Pradesh",
  "u.p.": "Uttar Pradesh",
  wb: "West Bengal",
  "w bengal": "West Bengal",
  mp: "Madhya Pradesh",
  "m.p.": "Madhya Pradesh",
  chattisgarh: "Chhattisgarh",
  pondicherry: "Puducherry",
};

const DISTRICT_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru Urban",
  "bangalore urban": "Bengaluru Urban",
  "bangalore rural": "Bengaluru Rural",
  gurgaon: "Gurugram",
  allahabad: "Prayagraj",
  faizabad: "Ayodhya",
  aurangabad: "Chhatrapati Sambhajinagar",
  ahmednagar: "Ahilyanagar",
  osmanabad: "Dharashiv",
  calcutta: "Kolkata",
  bombay: "Mumbai City",
  mumbai: "Mumbai City",
  madras: "Chennai",
  mysore: "Mysuru",
  mohali: "Sahibzada Ajit Singh Nagar",
  "sas nagar": "Sahibzada Ajit Singh Nagar",
  noida: "Gautam Buddha Nagar",
  trivandrum: "Thiruvananthapuram",
  cochin: "Ernakulam",
  kochi: "Ernakulam",
  calicut: "Kozhikode",
  kanpur: "Kanpur Nagar",
};

const CITY_ALIASES: Record<string, string> = {
  bangalore: "Bengaluru",
  bombay: "Mumbai",
  calcutta: "Kolkata",
  madras: "Chennai",
  gurgaon: "Gurugram",
};

export function normalizeGeoName(value: unknown): string {
  if (value == null) return "";
  return String(value).trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
}

function resolveStateDisplayName(raw: string): string {
  const norm = normalizeGeoName(raw);
  if (!norm) return "";
  return STATE_ALIASES[norm] || String(raw).trim().replace(/\s+/g, " ");
}

function resolveDistrictDisplayName(raw: string): string {
  const norm = normalizeGeoName(raw);
  if (!norm) return "";
  return DISTRICT_ALIASES[norm] || String(raw).trim().replace(/\s+/g, " ");
}

function resolveCityDisplayName(raw: string): string {
  const norm = normalizeGeoName(raw);
  if (!norm) return "";
  return CITY_ALIASES[norm] || String(raw).trim().replace(/\s+/g, " ");
}

export function stateCountryId(state: PartyGeoState): string {
  const c = state.country;
  if (!c) return "";
  if (typeof c === "object" && c._id) return String(c._id);
  return String(c);
}

export function districtStateId(district: PartyGeoDistrict): string {
  const s = district.state;
  if (!s) return "";
  if (typeof s === "object" && s._id) return String(s._id);
  return String(s);
}

export function cityStateId(city: PartyGeoCity): string {
  const s = city.state;
  if (!s) return "";
  if (typeof s === "object" && s._id) return String(s._id);
  return String(s);
}

export function cityDistrictId(city: PartyGeoCity): string {
  const d = city.district;
  if (!d) return "";
  if (typeof d === "object" && d._id) return String(d._id);
  return String(d);
}

export function buildPartyGeoResolver(catalog: PartyGeoCatalog) {
  const districtsList = catalog.districts || [];

  const countryByNorm = new Map<string, PartyGeoCountry>();
  for (const c of catalog.countries) {
    countryByNorm.set(normalizeGeoName(c.name), c);
  }

  const statesByNorm = new Map<string, PartyGeoState>();
  for (const s of catalog.states) {
    statesByNorm.set(normalizeGeoName(s.name), s);
  }

  const districtsByStateNorm = new Map<string, Map<string, PartyGeoDistrict>>();
  for (const d of districtsList) {
    const sid = districtStateId(d);
    if (!sid) continue;
    if (!districtsByStateNorm.has(sid)) districtsByStateNorm.set(sid, new Map());
    districtsByStateNorm.get(sid)!.set(normalizeGeoName(d.name), d);
  }

  const citiesByDistrictNorm = new Map<string, Map<string, PartyGeoCity>>();
  const citiesByStateNorm = new Map<string, Map<string, PartyGeoCity>>();
  for (const city of catalog.cities) {
    const did = cityDistrictId(city);
    const sid = cityStateId(city);
    const norm = normalizeGeoName(city.name);
    if (did) {
      if (!citiesByDistrictNorm.has(did)) citiesByDistrictNorm.set(did, new Map());
      citiesByDistrictNorm.get(did)!.set(norm, city);
    }
    if (sid) {
      if (!citiesByStateNorm.has(sid)) citiesByStateNorm.set(sid, new Map());
      if (!citiesByStateNorm.get(sid)!.has(norm)) {
        citiesByStateNorm.get(sid)!.set(norm, city);
      }
    }
  }

  function findCountry(raw?: string): PartyGeoCountry | null {
    const text = raw?.trim();
    if (!text) {
      return countryByNorm.get("india") || catalog.countries[0] || null;
    }
    return countryByNorm.get(normalizeGeoName(text)) || null;
  }

  function findState(raw?: string, countryId?: string): PartyGeoState | null {
    const display = resolveStateDisplayName(raw || "");
    if (!display) return null;
    const hit = statesByNorm.get(normalizeGeoName(display));
    if (!hit) return null;
    if (countryId && stateCountryId(hit) !== countryId) return null;
    return hit;
  }

  function findDistrict(raw: string | undefined, stateId: string): PartyGeoDistrict | null {
    const display = resolveDistrictDisplayName(raw || "");
    if (!display || !stateId) return null;
    const map = districtsByStateNorm.get(stateId);
    if (!map) return null;
    return map.get(normalizeGeoName(display)) || map.get(normalizeGeoName(raw)) || null;
  }

  function findCity(
    raw: string | undefined,
    stateId: string,
    districtId?: string | null
  ): PartyGeoCity | null {
    const display = resolveCityDisplayName(raw || "");
    if (!display) return null;
    const normDisplay = normalizeGeoName(display);
    const normRaw = normalizeGeoName(raw);

    if (districtId) {
      const dMap = citiesByDistrictNorm.get(districtId);
      if (dMap) {
        const hit = dMap.get(normDisplay) || dMap.get(normRaw);
        if (hit) return hit;
      }
    }

    if (stateId) {
      const sMap = citiesByStateNorm.get(stateId);
      if (sMap) {
        return sMap.get(normDisplay) || sMap.get(normRaw) || null;
      }
    }
    return null;
  }

  function resolveFromText(input: PartyGeoTextInput): PartyGeoIds {
    const country = findCountry(input.country);
    const country_id = country?._id || null;

    const stateSource = input.state || "";
    const stateRow = findState(stateSource, country_id || undefined);
    const state_id = stateRow?._id || null;

    const districtSource = input.district || "";
    const districtRow = state_id ? findDistrict(districtSource, state_id) : null;
    let district_id = districtRow?._id || null;
    let resolvedDistrictName = districtRow?.name;

    // Strictly resolve city from input.city (do not conflate district into city)
    const citySource = input.city || "";
    const cityRow = state_id ? findCity(citySource, state_id, district_id) : null;
    const city_id = cityRow?._id || null;

    // If city matched and carries a parent district while district_id wasn't resolved yet, infer it
    if (cityRow && !district_id) {
      const inferredDid = cityDistrictId(cityRow);
      if (inferredDid) {
        district_id = inferredDid;
        resolvedDistrictName = labelForDistrictId(inferredDid) || resolvedDistrictName;
      }
    }

    return {
      country_id,
      state_id,
      district_id,
      city_id,
      state: stateRow?.name || (stateSource ? resolveStateDisplayName(stateSource) : undefined),
      district:
        resolvedDistrictName ||
        (districtSource ? resolveDistrictDisplayName(districtSource) : undefined),
    };
  }

  function stateOptionsForCountry(countryId: string): PartyGeoState[] {
    if (!countryId) return [];
    return catalog.states.filter((s) => stateCountryId(s) === countryId);
  }

  function districtOptionsForState(stateId: string): PartyGeoDistrict[] {
    if (!stateId) return [];
    return districtsList.filter((d) => districtStateId(d) === stateId);
  }

  function cityOptionsForDistrict(districtId: string, stateIdFallback?: string): PartyGeoCity[] {
    if (districtId) {
      return catalog.cities.filter((c) => cityDistrictId(c) === districtId);
    }
    if (stateIdFallback) {
      return catalog.cities.filter((c) => cityStateId(c) === stateIdFallback);
    }
    return [];
  }

  function cityOptionsForState(stateId: string): PartyGeoCity[] {
    if (!stateId) return [];
    return catalog.cities.filter((c) => cityStateId(c) === stateId);
  }

  function labelForCountryId(countryId: string): string {
    return catalog.countries.find((c) => c._id === countryId)?.name || "";
  }

  function labelForStateId(stateId: string): string {
    return catalog.states.find((s) => s._id === stateId)?.name || "";
  }

  function labelForDistrictId(districtId: string): string {
    return districtsList.find((d) => d._id === districtId)?.name || "";
  }

  function labelForCityId(cityId: string): string {
    return catalog.cities.find((c) => c._id === cityId)?.name || "";
  }

  return {
    resolveFromText,
    findCountry,
    findState,
    findDistrict,
    findCity,
    stateOptionsForCountry,
    districtOptionsForState,
    cityOptionsForDistrict,
    cityOptionsForState,
    labelForCountryId,
    labelForStateId,
    labelForDistrictId,
    labelForCityId,
    allStateNames: catalog.states.map((s) => s.name).sort(),
    allDistrictNames: districtsList.map((d) => d.name).sort(),
    allCityNames: catalog.cities.map((c) => c.name).sort(),
  };
}

export function partyDistrictDisplay(
  party: Record<string, unknown>,
  resolver?: ReturnType<typeof buildPartyGeoResolver>
): string {
  const districtId = party.district_id != null ? String(party.district_id) : "";
  if (districtId && resolver) {
    const n = resolver.labelForDistrictId(districtId);
    if (n) return n;
  }
  if (party.district) return String(party.district);
  const b = (party.billing_address || {}) as Record<string, unknown>;
  if (b.district) return String(b.district);
  return "";
}

export function partyCityDisplay(
  party: Record<string, unknown>,
  resolver?: ReturnType<typeof buildPartyGeoResolver>
): string {
  const cityId = party.city_id != null ? String(party.city_id) : "";
  if (cityId && resolver) {
    const n = resolver.labelForCityId(cityId);
    if (n) return n;
  }
  const b = (party.billing_address || {}) as Record<string, unknown>;
  if (b.city) return String(b.city);
  return "";
}

/**
 * Case-insensitively deduplicates ordered geography parts (e.g. [city, district, state])
 * so ["Nagpur", "Nagpur", "Maharashtra"] renders as ["Nagpur", "Maharashtra"],
 * while ["Baramati", "Pune", "Maharashtra"] stays intact.
 */
export function dedupeGeoParts(parts: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}
