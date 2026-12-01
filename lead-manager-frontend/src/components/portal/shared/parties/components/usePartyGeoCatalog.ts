"use client";

import { useMemo } from "react";
import {
  useListPartyCountriesQuery,
  useListPartyStatesQuery,
  useListPartyDistrictsQuery,
  useListPartyCitiesQuery,
} from "@/store/api";
import {
  buildPartyGeoResolver,
  type PartyGeoCatalog,
  type PartyGeoCountry,
  type PartyGeoState,
  type PartyGeoDistrict,
  type PartyGeoCity,
} from "@/lib/partyGeo";

function toArray<T>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data)) {
    return (raw as { data: T[] }).data;
  }
  return [];
}

export function usePartyGeoFullCatalog(enabled = true) {
  const { data: countriesData, isLoading: loadingCountries } = useListPartyCountriesQuery(
    { limit: 500, status: "active" },
    { skip: !enabled }
  );
  const { data: statesData, isLoading: loadingStates } = useListPartyStatesQuery(
    { limit: 5000, status: "active" },
    { skip: !enabled }
  );
  const { data: districtsData, isLoading: loadingDistricts } = useListPartyDistrictsQuery(
    { limit: 5000, status: "active" },
    { skip: !enabled }
  );
  const { data: citiesData, isLoading: loadingCities } = useListPartyCitiesQuery(
    { limit: 10000, status: "active" },
    { skip: !enabled }
  );

  const catalog: PartyGeoCatalog = useMemo(() => {
    const countries = toArray<PartyGeoCountry>(countriesData);
    const states = toArray<PartyGeoState>(statesData);
    const districts = toArray<PartyGeoDistrict>(districtsData);
    const cities = toArray<PartyGeoCity>(citiesData);
    return { countries, states, districts, cities };
  }, [countriesData, statesData, districtsData, citiesData]);

  const resolver = useMemo(() => buildPartyGeoResolver(catalog), [catalog]);

  return {
    catalog,
    resolver,
    isLoading: loadingCountries || loadingStates || loadingDistricts || loadingCities,
  };
}

export function usePartyGeoCascading(
  countryId: string,
  stateId: string,
  districtId = "",
  enabled = true
) {
  const { data: countriesData, isLoading: loadingCountries } = useListPartyCountriesQuery(
    { limit: 500, status: "active" },
    { skip: !enabled }
  );
  const { data: statesData, isLoading: loadingStates } = useListPartyStatesQuery(
    { limit: 1000, country_id: countryId, status: "active" },
    { skip: !enabled || !countryId }
  );
  const { data: districtsData, isLoading: loadingDistricts, isFetching: fetchingDistricts } =
    useListPartyDistrictsQuery(
      { limit: 1000, state_id: stateId, status: "active" },
      { skip: !enabled || !stateId }
    );

  const countries = useMemo(() => toArray<PartyGeoCountry>(countriesData), [countriesData]);
  const states = useMemo(
    () => (countryId ? toArray<PartyGeoState>(statesData) : []),
    [countryId, statesData]
  );
  const districts = useMemo(
    () => (stateId ? toArray<PartyGeoDistrict>(districtsData) : []),
    [stateId, districtsData]
  );

  const hasDistrictsForState = Boolean(stateId && districts.length > 0);
  const shouldQueryCitiesByDistrict = Boolean(enabled && districtId);
  const shouldQueryCitiesByStateFallback = Boolean(
    enabled && stateId && !districtId && !loadingDistricts && !fetchingDistricts && districts.length === 0
  );

  const { data: citiesData, isLoading: loadingCities } = useListPartyCitiesQuery(
    shouldQueryCitiesByDistrict
      ? { limit: 2000, district_id: districtId, status: "active" }
      : { limit: 2000, state_id: stateId, status: "active" },
    { skip: !shouldQueryCitiesByDistrict && !shouldQueryCitiesByStateFallback }
  );

  const cities = useMemo(() => {
    if (!shouldQueryCitiesByDistrict && !shouldQueryCitiesByStateFallback) return [] as PartyGeoCity[];
    return toArray<PartyGeoCity>(citiesData);
  }, [citiesData, shouldQueryCitiesByDistrict, shouldQueryCitiesByStateFallback]);

  const resolver = useMemo(
    () => buildPartyGeoResolver({ countries, states, districts, cities }),
    [countries, states, districts, cities]
  );

  return {
    countries,
    states,
    districts,
    cities,
    hasDistrictsForState,
    resolver,
    isLoading: loadingCountries || loadingStates || loadingDistricts || loadingCities,
  };
}
