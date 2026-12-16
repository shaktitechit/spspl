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

/**
 * Full geo catalog hook — use for bulk text resolution, spreadsheets, and read-only lookups.
 * For interactive form dropdowns, prefer `usePartyGeoCascading` which queries server-filtered slices.
 */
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
    const countries = (Array.isArray(countriesData?.data) ? countriesData.data : []) as PartyGeoCountry[];
    const states = (Array.isArray(statesData?.data) ? statesData.data : []) as PartyGeoState[];
    const districts = (Array.isArray(districtsData?.data) ? districtsData.data : []) as PartyGeoDistrict[];
    const cities = (Array.isArray(citiesData?.data) ? citiesData.data : []) as PartyGeoCity[];
    return { countries, states, districts, cities };
  }, [countriesData, statesData, districtsData, citiesData]);

  const resolver = useMemo(() => buildPartyGeoResolver(catalog), [catalog]);

  return {
    catalog,
    resolver,
    isLoading: loadingCountries || loadingStates || loadingDistricts || loadingCities,
  };
}

/**
 * Scalable server-filtered cascading hook for interactive 4-tier forms:
 * Country -> State -> District -> City / Town.
 */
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

  const countries = useMemo(
    () => (Array.isArray(countriesData?.data) ? countriesData.data : []) as PartyGeoCountry[],
    [countriesData]
  );
  const states = useMemo(
    () => (countryId && Array.isArray(statesData?.data) ? statesData.data : []) as PartyGeoState[],
    [countryId, statesData]
  );
  const districts = useMemo(
    () => (stateId && Array.isArray(districtsData?.data) ? districtsData.data : []) as PartyGeoDistrict[],
    [stateId, districtsData]
  );

  const hasDistrictsForState = Boolean(stateId && districts.length > 0);
  // Query cities by district when selected; if state has no districts configured, fall back to state_id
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
    return (Array.isArray(citiesData?.data) ? citiesData.data : []) as PartyGeoCity[];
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
