"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import {
  useCreatePartyCityMutation,
  useGetPartyCityQuery,
  useListPartyCountriesQuery,
  useListPartyStatesQuery,
  useListPartyDistrictsQuery,
  usePatchPartyCityMutation,
} from "@/store/api";
import { LargeModalPortal } from "@/components/portal/shared/LargeModalPortal";
import { Plus, X } from "lucide-react";
import PartyDistrictDetailModal from "./PartyDistrictDetailModal";

export type PartyCityDetailModalProps = {
  cityId?: string | null;
  create?: boolean;
  open?: boolean;
  initialName?: string;
  defaultStateId?: string;
  defaultStateName?: string;
  defaultCountryId?: string;
  defaultDistrictId?: string;
  onClose: () => void;
  onSuccess?: (city?: any) => void;
};

const inputClass =
  "w-full rounded-lg border border-slate-200/95 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 dark:border-white/15 dark:bg-slate-950 dark:text-slate-50";
const labelClass = "text-xs font-semibold text-slate-700 dark:text-slate-300";
const btnSecondaryClass =
  "rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 cursor-pointer";
const btnPrimaryClass =
  "rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white hover:bg-primary-hover dark:bg-primary dark:hover:bg-primary-hover cursor-pointer";

function toArray(raw: unknown): any[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object" && Array.isArray((raw as { data?: unknown }).data)) {
    return (raw as { data: any[] }).data;
  }
  return [];
}

export default function PartyCityDetailModal({
  cityId = null,
  create = false,
  open = true,
  initialName = "",
  defaultStateId = "",
  defaultCountryId = "",
  defaultDistrictId = "",
  onClose,
  onSuccess,
}: PartyCityDetailModalProps) {
  const isEdit = !create && !!cityId;

  const { data: cityData, isLoading } = useGetPartyCityQuery(cityId || "", {
    skip: !isEdit || !open,
  });
  const { data: countriesData } = useListPartyCountriesQuery(
    { limit: 1000, status: "active" },
    { skip: !open }
  );
  const countries = useMemo(() => toArray(countriesData), [countriesData]);

  const [countryId, setCountryId] = useState(defaultCountryId);
  const { data: statesData } = useListPartyStatesQuery(
    countryId ? { limit: 1000, country_id: countryId, status: "active" } : { limit: 0 },
    { skip: !countryId || !open }
  );
  const states = useMemo(() => toArray(statesData), [statesData]);

  const [stateId, setStateId] = useState(defaultStateId);
  const { data: districtsData } = useListPartyDistrictsQuery(
    stateId ? { limit: 1000, state_id: stateId, status: "active" } : { limit: 0 },
    { skip: !stateId || !open }
  );
  const districts = useMemo(() => toArray(districtsData), [districtsData]);

  const [createCity] = useCreatePartyCityMutation();
  const [patchCity] = usePatchPartyCityMutation();

  const [name, setName] = useState(initialName);
  const [districtId, setDistrictId] = useState(defaultDistrictId);
  const [localityType, setLocalityType] = useState<"city" | "town" | "other">("city");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [districtModalOpen, setDistrictModalOpen] = useState(false);

  const districtRequired = districts.length > 0;

  useEffect(() => {
    if (isEdit && cityData) {
      setName(cityData.name || "");
      const st =
        cityData.state && typeof cityData.state === "object" ? cityData.state : null;
      const sid = st ? st._id : cityData.state;
      setStateId(String(sid || ""));
      const c =
        st?.country && typeof st.country === "object" ? st.country._id : st?.country;
      if (c) setCountryId(String(c));
      const d =
        cityData.district && typeof cityData.district === "object"
          ? cityData.district._id
          : cityData.district;
      setDistrictId(d ? String(d) : "");
      setLocalityType(cityData.locality_type || "city");
      setDescription(cityData.description || "");
      setIsActive(cityData.is_active !== false);
    } else if (create) {
      setName(initialName || "");
      setCountryId(defaultCountryId || countries[0]?._id || "");
      setStateId(defaultStateId || "");
      setDistrictId(defaultDistrictId || "");
      setLocalityType("city");
      setDescription("");
      setIsActive(true);
    }
  }, [isEdit, create, cityData, initialName, defaultCountryId, defaultStateId, defaultDistrictId, countries]);

  useEffect(() => {
    if (!stateId && states.length > 0 && create) {
      setStateId(states[0]._id);
    }
  }, [states, stateId, create]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("City / Town name is required");
      return;
    }
    if (!stateId) {
      toast.error("State is required");
      return;
    }
    if (districtRequired && !districtId) {
      toast.error("District is required");
      return;
    }

    setIsSaving(true);
    try {
      const body = {
        name: name.trim(),
        state: stateId,
        district: districtId || null,
        locality_type: localityType,
        description: description.trim(),
        is_active: isActive,
      };
      let savedCity;
      if (isEdit && cityId) {
        savedCity = await patchCity({ id: cityId, patch: body }).unwrap();
        toast.success("City / Town updated");
      } else {
        savedCity = await createCity(body).unwrap();
        toast.success("City / Town created");
      }
      onSuccess?.(savedCity);
      onClose();
    } catch (err: any) {
      toast.error(err?.data?.message || "Failed to save city / town");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <LargeModalPortal>
      <div className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-white/5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {isEdit ? "Edit City / Town" : "Create City / Town"}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-slate-400 cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>

          <form onSubmit={handleSave} className="p-4 space-y-4">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-slate-500">Loading…</div>
            ) : (
              <>
                <div className="space-y-1">
                  <label className={labelClass}>Country *</label>
                  <select
                    value={countryId}
                    onChange={(e) => {
                      setCountryId(e.target.value);
                      setStateId("");
                      setDistrictId("");
                    }}
                    className={inputClass}
                    required
                  >
                    <option value="">Select country</option>
                    {countries.map((c: any) => (
                      <option key={c._id} value={c._id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className={labelClass}>State *</label>
                  <select
                    value={stateId}
                    onChange={(e) => {
                      setStateId(e.target.value);
                      setDistrictId("");
                    }}
                    className={inputClass}
                    required
                    disabled={!countryId}
                  >
                    <option value="">Select state</option>
                    {states.map((s: any) => (
                      <option key={s._id} value={s._id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className={labelClass}>
                      District {districtRequired ? "*" : "(optional)"}
                    </label>
                    {stateId && (
                      <button
                        type="button"
                        onClick={() => setDistrictModalOpen(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:text-primary-hover dark:text-primary cursor-pointer"
                      >
                        <Plus className="size-3" />
                        <span>Add District</span>
                      </button>
                    )}
                  </div>
                  <select
                    value={districtId}
                    onChange={(e) => setDistrictId(e.target.value)}
                    className={inputClass}
                    required={districtRequired}
                    disabled={!stateId}
                  >
                    <option value="">
                      {districtRequired ? "Select district" : "Select district (optional)"}
                    </option>
                    {districts.map((d: any) => (
                      <option key={d._id} value={d._id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1 sm:col-span-2">
                    <label className={labelClass}>City / Town Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Pune / Baramati"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className={labelClass}>Type</label>
                    <select
                      value={localityType}
                      onChange={(e) => setLocalityType(e.target.value as "city" | "town" | "other")}
                      className={inputClass}
                    >
                      <option value="city">City</option>
                      <option value="town">Town</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className={labelClass}>Description</label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    className={`${inputClass} resize-none`}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 rounded"
                  />
                  Active
                </label>
              </>
            )}
            <div className="flex justify-end gap-2 pt-4 border-t border-slate-100 dark:border-white/5">
              <button type="button" onClick={onClose} className={btnSecondaryClass} disabled={isSaving}>
                Cancel
              </button>
              <button type="submit" className={btnPrimaryClass} disabled={isSaving || isLoading}>
                Save
              </button>
            </div>
          </form>
        </div>
      </div>

      {districtModalOpen && (
        <PartyDistrictDetailModal
          districtId={null}
          create={true}
          defaultCountryId={countryId || undefined}
          defaultStateId={stateId || undefined}
          onClose={() => setDistrictModalOpen(false)}
          onSuccess={(created) => {
            const id = String(created?._id ?? created?.id ?? "");
            if (id) setDistrictId(id);
          }}
        />
      )}
    </LargeModalPortal>
  );
}
