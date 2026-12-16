"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { usePartyGeoCascading } from "./usePartyGeoCatalog";
import PartyCountryDetailModal from "../modals/PartyCountryDetailModal";
import PartyStateDetailModal from "../modals/PartyStateDetailModal";
import PartyDistrictDetailModal from "../modals/PartyDistrictDetailModal";
import PartyCityDetailModal from "../modals/PartyCityDetailModal";

export type PartyGeoFieldsValue = {
  country_id: string;
  state_id: string;
  district_id?: string;
  city_id: string;
  state: string;
  district?: string;
};

export type PartyGeoFieldsProps = {
  value: PartyGeoFieldsValue;
  onChange: (next: PartyGeoFieldsValue) => void;
  inputClass: string;
  labelClass: string;
  disabled?: boolean;
  showDistrict?: boolean;
  /** Sync billing/shipping address country/state/district/city names when masters change */
  onSyncAddressNames?: (names: {
    country?: string;
    state?: string;
    district?: string;
    city?: string;
  }) => void;
};

export function PartyGeoFields({
  value,
  onChange,
  inputClass,
  labelClass,
  disabled = false,
  showDistrict = true,
  onSyncAddressNames,
}: PartyGeoFieldsProps) {
  const districtId = value.district_id || "";
  const { countries, states, districts, cities, hasDistrictsForState, resolver } =
    usePartyGeoCascading(value.country_id, value.state_id, districtId);

  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [districtModalOpen, setDistrictModalOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);

  const patch = (
    partial: Partial<PartyGeoFieldsValue>,
    address?: { country?: string; state?: string; district?: string; city?: string }
  ) => {
    onChange({ ...value, ...partial });
    if (address && onSyncAddressNames) onSyncAddressNames(address);
  };

  const handleCountryCreated = (created: any) => {
    const id = String(created?._id ?? created?.id ?? "");
    const name = String(created?.name ?? "");
    if (id) {
      patch(
        { country_id: id, state_id: "", district_id: "", city_id: "", state: "", district: "" },
        { country: name || undefined, state: "", district: "", city: "" }
      );
    }
  };

  const handleStateCreated = (created: any) => {
    const id = String(created?._id ?? created?.id ?? "");
    const name = String(created?.name ?? "");
    const cId =
      created?.country && typeof created.country === "object"
        ? created.country._id
        : created?.country;
    if (id) {
      patch(
        {
          ...(cId && !value.country_id ? { country_id: String(cId) } : {}),
          state_id: id,
          district_id: "",
          city_id: "",
          state: name,
          district: "",
        },
        { state: name || undefined, district: "", city: "" }
      );
    }
  };

  const handleDistrictCreated = (created: any) => {
    const id = String(created?._id ?? created?.id ?? "");
    const name = String(created?.name ?? "");
    const st = created?.state && typeof created.state === "object" ? created.state : null;
    const sid = st ? st._id : created?.state;
    const cid = st?.country && typeof st.country === "object" ? st.country._id : st?.country;
    if (id) {
      patch(
        {
          ...(cid && !value.country_id ? { country_id: String(cid) } : {}),
          ...(sid && !value.state_id
            ? { state_id: String(sid), state: st?.name || value.state }
            : {}),
          district_id: id,
          district: name,
          city_id: "",
        },
        { district: name || undefined, city: "" }
      );
    }
  };

  const handleCityCreated = (created: any) => {
    const id = String(created?._id ?? created?.id ?? "");
    const name = String(created?.name ?? "");
    const dist =
      created?.district && typeof created.district === "object" ? created.district : null;
    const did = dist ? dist._id : created?.district;
    const st = created?.state && typeof created.state === "object" ? created.state : dist?.state;
    const sid = st && typeof st === "object" ? st._id : created?.state;
    const cid = st?.country && typeof st.country === "object" ? st.country._id : st?.country;
    if (id) {
      patch(
        {
          ...(cid && !value.country_id ? { country_id: String(cid) } : {}),
          ...(sid && !value.state_id
            ? { state_id: String(sid), state: st?.name || value.state }
            : {}),
          ...(did && !districtId
            ? { district_id: String(did), district: dist?.name || value.district }
            : {}),
          city_id: id,
        },
        {
          ...(dist?.name && !districtId ? { district: dist.name } : {}),
          city: name || undefined,
        }
      );
    }
  };

  const cityDisabled =
    disabled || !value.state_id || (showDistrict && hasDistrictsForState && !districtId);

  return (
    <>
      {/* 1. Country */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className={labelClass}>Country</label>
          {!disabled && (
            <button
              type="button"
              onClick={() => setCountryModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover dark:text-primary dark:hover:text-primary-hover transition-colors cursor-pointer"
              title="Add new country"
            >
              <Plus className="size-3" />
              <span>Add Country</span>
            </button>
          )}
        </div>
        <select
          className={inputClass}
          value={value.country_id}
          onChange={(e) => {
            const country_id = e.target.value;
            const countryName = resolver.labelForCountryId(country_id);
            patch(
              { country_id, state_id: "", district_id: "", city_id: "", state: "", district: "" },
              { country: countryName || undefined, state: "", district: "", city: "" }
            );
          }}
          disabled={disabled}
        >
          <option value="">Select country (optional)</option>
          {countries.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
          {value.country_id && !countries.some((c) => c._id === value.country_id) && (
            <option value={value.country_id}>Selected Country</option>
          )}
        </select>
      </div>

      {/* 2. State */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className={labelClass}>State</label>
          {!disabled && (
            <button
              type="button"
              onClick={() => setStateModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover dark:text-primary dark:hover:text-primary-hover transition-colors cursor-pointer"
              title="Add new state"
            >
              <Plus className="size-3" />
              <span>Add State</span>
            </button>
          )}
        </div>
        <select
          className={inputClass}
          value={value.state_id}
          onChange={(e) => {
            const state_id = e.target.value;
            const stateName = resolver.labelForStateId(state_id);
            patch(
              { state_id, district_id: "", city_id: "", state: stateName, district: "" },
              { state: stateName || undefined, district: "", city: "" }
            );
          }}
          disabled={disabled || !value.country_id}
        >
          <option value="">Select state (optional)</option>
          {states.map((s) => (
            <option key={s._id} value={s._id}>
              {s.name}
            </option>
          ))}
          {value.state_id && !states.some((s) => s._id === value.state_id) && (
            <option value={value.state_id}>{value.state || "Selected State"}</option>
          )}
        </select>
      </div>

      {/* 3. District */}
      {showDistrict && (
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className={labelClass}>District</label>
            {!disabled && (
              <button
                type="button"
                onClick={() => setDistrictModalOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover dark:text-primary dark:hover:text-primary-hover transition-colors cursor-pointer"
                title="Add new district"
              >
                <Plus className="size-3" />
                <span>Add District</span>
              </button>
            )}
          </div>
          <select
            className={inputClass}
            value={districtId}
            onChange={(e) => {
              const nextDistrictId = e.target.value;
              const districtName = resolver.labelForDistrictId(nextDistrictId);
              patch(
                { district_id: nextDistrictId, district: districtName, city_id: "" },
                { district: districtName || undefined, city: "" }
              );
            }}
            disabled={disabled || !value.state_id}
          >
            <option value="">
              {!value.state_id
                ? "Select state first"
                : districts.length === 0
                  ? "No districts in state (optional)"
                  : "Select district (optional)"}
            </option>
            {districts.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
            {districtId && !districts.some((d) => d._id === districtId) && (
              <option value={districtId}>{value.district || "Selected District"}</option>
            )}
          </select>
          {!districtId && value.district && (
            <p className="text-[11px] text-amber-600 dark:text-amber-400">
              Legacy district text: &ldquo;{value.district}&rdquo; — select from list to link master.
            </p>
          )}
        </div>
      )}

      {/* 4. City / Town */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label className={labelClass}>City / Town</label>
          {!disabled && (
            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover dark:text-primary dark:hover:text-primary-hover transition-colors cursor-pointer"
              title="Add new city or town"
            >
              <Plus className="size-3" />
              <span>Add City / Town</span>
            </button>
          )}
        </div>
        <select
          className={inputClass}
          value={value.city_id}
          onChange={(e) => {
            const city_id = e.target.value;
            const cityName = resolver.labelForCityId(city_id);
            patch({ city_id }, { city: cityName || undefined });
          }}
          disabled={cityDisabled}
        >
          <option value="">
            {!value.state_id
              ? "Select state first"
              : showDistrict && hasDistrictsForState && !districtId
                ? "Select district first"
                : "Select city / town (optional)"}
          </option>
          {cities.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
          {value.city_id && !cities.some((c) => c._id === value.city_id) && (
            <option value={value.city_id}>Selected City / Town</option>
          )}
        </select>
      </div>

      {countryModalOpen && (
        <PartyCountryDetailModal
          countryId={null}
          create={true}
          onClose={() => setCountryModalOpen(false)}
          onSuccess={handleCountryCreated}
        />
      )}

      {stateModalOpen && (
        <PartyStateDetailModal
          stateId={null}
          create={true}
          defaultCountryId={value.country_id || undefined}
          onClose={() => setStateModalOpen(false)}
          onSuccess={handleStateCreated}
        />
      )}

      {districtModalOpen && (
        <PartyDistrictDetailModal
          districtId={null}
          create={true}
          defaultCountryId={value.country_id || undefined}
          defaultStateId={value.state_id || undefined}
          onClose={() => setDistrictModalOpen(false)}
          onSuccess={handleDistrictCreated}
        />
      )}

      {cityModalOpen && (
        <PartyCityDetailModal
          cityId={null}
          create={true}
          defaultCountryId={value.country_id || undefined}
          defaultStateId={value.state_id || undefined}
          defaultDistrictId={districtId || undefined}
          onClose={() => setCityModalOpen(false)}
          onSuccess={handleCityCreated}
        />
      )}
    </>
  );
}
