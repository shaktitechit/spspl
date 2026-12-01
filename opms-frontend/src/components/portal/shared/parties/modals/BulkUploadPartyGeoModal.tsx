"use client";

import { LargeModalPortal } from "@/components/portal/shared/ui/modals/LargeModalPortal";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useBulkCreatePartyCountriesMutation,
  useBulkCreatePartyStatesMutation,
  useBulkCreatePartyDistrictsMutation,
  useBulkCreatePartyCitiesMutation,
  type PartyCountryBulkInput,
  type PartyStateBulkInput,
  type PartyDistrictBulkInput,
  type PartyCityBulkInput,
  type GeoBulkCreateResult,
} from "@/store/api";
import {
  batchCount,
  BULK_GEO_UPLOAD_BATCH_SIZE,
  runBatchesCollect,
} from "@/lib/bulkUploadBatches";
import { canBulkManagePartyGeo } from "@/lib/permissions";
import { toast } from "@/lib/toast";
import { mutationRejectedMessage } from "@/lib/mutationMessages";
import { useAppSelector } from "@/store/hooks";
import { usePartyGeoFullCatalog } from "@/components/portal/shared/parties/components/usePartyGeoCatalog";
import {
  cityDistrictId,
  cityStateId,
  districtStateId,
  normalizeGeoName,
  stateCountryId,
  type PartyGeoCountry,
  type PartyGeoDistrict,
  type PartyGeoState,
} from "@/lib/partyGeo";
import {
  downloadGeoBulkIssuesCsv,
  downloadGeoTemplateCsv,
  MAX_GEO_BULK_FILE_BYTES,
  parseGeoImportFileText,
  parseImportBoolean,
  pickImportField,
  type PartyGeoEntityKind,
} from "@/lib/geoBulkCsv";
import { CheckCircle2, Download, FileSpreadsheet, Upload, AlertTriangle } from "lucide-react";

export type BulkUploadPartyGeoModalProps = {
  entity: PartyGeoEntityKind;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultCountryId?: string;
  defaultStateId?: string;
  defaultDistrictId?: string;
};

type RowStatus = "ready" | "skip" | "invalid";

type PreviewRow = {
  rowNumber: number;
  name: string;
  iso_code?: string;
  code?: string;
  locality_type?: "city" | "town" | "other";
  countryLabel: string;
  stateLabel: string;
  districtLabel: string;
  description: string;
  is_active: boolean;
  status: RowStatus;
  reason?: string;
  payload?:
    | PartyCountryBulkInput
    | PartyStateBulkInput
    | PartyDistrictBulkInput
    | PartyCityBulkInput;
};

type UploadSummary = {
  createdCount: number;
  skippedCount: number;
  failedCount: number;
  issues: Array<{
    type: "skipped" | "failed";
    rowNumber: number;
    name: string;
    reason: string;
  }>;
};

const ENTITY_META: Record<
  PartyGeoEntityKind,
  {
    title: string;
    plural: string;
    subtitle: string;
    requiredCols: string[];
    optionalCols: string[];
  }
> = {
  country: {
    title: "Bulk Upload Countries",
    plural: "countries",
    subtitle: "Import countries via CSV or JSON file.",
    requiredCols: ["name"],
    optionalCols: ["iso_code", "description", "is_active"],
  },
  state: {
    title: "Bulk Upload States",
    plural: "states",
    subtitle: "Import states / provinces linked to existing countries.",
    requiredCols: ["name", "country (or select default below)"],
    optionalCols: ["description", "is_active"],
  },
  district: {
    title: "Bulk Upload Districts",
    plural: "districts",
    subtitle: "Import districts linked to existing states.",
    requiredCols: ["name", "state (or select default below)"],
    optionalCols: ["country", "code", "description", "is_active"],
  },
  city: {
    title: "Bulk Upload Cities / Towns",
    plural: "cities / towns",
    subtitle: "Import cities and towns linked to states and districts.",
    requiredCols: ["name", "state (or default)", "district (required if state has districts)"],
    optionalCols: ["country", "locality_type (city|town|other)", "description", "is_active"],
  },
};

const VALID_LOCALITY_TYPES = new Set(["city", "town", "other"]);

const btnSecondaryClass =
  "rounded-lg border border-slate-200/95 px-3 py-2 text-xs font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-white/15 dark:text-slate-100 dark:hover:bg-white/5 cursor-pointer";

export function BulkUploadPartyGeoModal(props: BulkUploadPartyGeoModalProps) {
  if (!props.open) return null;
  return <BulkUploadPartyGeoModalContent {...props} />;
}

function BulkUploadPartyGeoModalContent({
  entity,
  open,
  onClose,
  onSuccess,
  defaultCountryId = "",
  defaultStateId = "",
  defaultDistrictId = "",
}: BulkUploadPartyGeoModalProps) {
  const user = useAppSelector((s) => s.auth.user);
  const mayBulkManage = canBulkManagePartyGeo(user);
  const meta = ENTITY_META[entity];

  const { catalog, resolver, isLoading: catalogLoading } = usePartyGeoFullCatalog(open);

  const [bulkCreateCountries, { isLoading: uploadingCountries }] =
    useBulkCreatePartyCountriesMutation();
  const [bulkCreateStates, { isLoading: uploadingStates }] =
    useBulkCreatePartyStatesMutation();
  const [bulkCreateDistricts, { isLoading: uploadingDistricts }] =
    useBulkCreatePartyDistrictsMutation();
  const [bulkCreateCities, { isLoading: uploadingCities }] =
    useBulkCreatePartyCitiesMutation();

  const isUploading =
    uploadingCountries || uploadingStates || uploadingDistricts || uploadingCities;

  const [file, setFile] = useState<File | null>(null);
  const [rawRecords, setRawRecords] = useState<Record<string, unknown>[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [uploadBatch, setUploadBatch] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [summary, setSummary] = useState<UploadSummary | null>(null);

  const [fallbackCountryId, setFallbackCountryId] = useState(defaultCountryId);
  const [fallbackStateId, setFallbackStateId] = useState(defaultStateId);
  const [fallbackDistrictId, setFallbackDistrictId] = useState(defaultDistrictId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isUploading) onClose();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isUploading, onClose]);

  const defaultStateOptions = useMemo(() => {
    if (!fallbackCountryId) return catalog.states;
    return catalog.states.filter((s) => stateCountryId(s) === fallbackCountryId);
  }, [catalog.states, fallbackCountryId]);

  const defaultDistrictOptions = useMemo(() => {
    if (fallbackStateId) {
      return catalog.districts.filter((d) => districtStateId(d) === fallbackStateId);
    }
    if (fallbackCountryId) {
      const stateIds = new Set(defaultStateOptions.map((s) => s._id));
      return catalog.districts.filter((d) => stateIds.has(districtStateId(d)));
    }
    return catalog.districts;
  }, [catalog.districts, fallbackStateId, fallbackCountryId, defaultStateOptions]);

  // Build lookup indexes mirroring backend disambiguation & duplicate checks
  const lookups = useMemo(() => {
    const countryById = new Map<string, PartyGeoCountry>();
    const countryByNorm = new Map<string, PartyGeoCountry>();
    const countryByIso = new Map<string, PartyGeoCountry>();
    for (const c of catalog.countries) {
      countryById.set(c._id, c);
      countryByNorm.set(normalizeGeoName(c.name), c);
      if (c.iso_code) countryByIso.set(normalizeGeoName(c.iso_code), c);
    }

    const stateById = new Map<string, PartyGeoState>();
    const statesByNorm = new Map<string, PartyGeoState[]>();
    const stateByCountryAndNorm = new Map<string, PartyGeoState>();
    for (const s of catalog.states) {
      stateById.set(s._id, s);
      const norm = normalizeGeoName(s.name);
      const list = statesByNorm.get(norm) || [];
      list.push(s);
      statesByNorm.set(norm, list);
      const cid = stateCountryId(s);
      if (cid) stateByCountryAndNorm.set(`${cid}::${norm}`, s);
    }

    const districtById = new Map<string, PartyGeoDistrict>();
    const districtsByNorm = new Map<string, PartyGeoDistrict[]>();
    const districtByStateAndNorm = new Map<string, PartyGeoDistrict>();
    const statesWithDistricts = new Set<string>();
    for (const d of catalog.districts) {
      districtById.set(d._id, d);
      const sid = districtStateId(d);
      const norm = normalizeGeoName(d.name);
      const list = districtsByNorm.get(norm) || [];
      list.push(d);
      districtsByNorm.set(norm, list);
      if (sid) {
        districtByStateAndNorm.set(`${sid}::${norm}`, d);
        statesWithDistricts.add(sid);
      }
    }

    const existingCityKeys = new Set<string>();
    for (const city of catalog.cities) {
      const norm = normalizeGeoName(city.name);
      const did = cityDistrictId(city);
      const sid = cityStateId(city);
      if (did) existingCityKeys.add(`d::${did}::${norm}`);
      else if (sid) existingCityKeys.add(`s::${sid}::${norm}`);
    }

    return {
      countryById,
      countryByNorm,
      countryByIso,
      stateById,
      statesByNorm,
      stateByCountryAndNorm,
      districtById,
      districtsByNorm,
      districtByStateAndNorm,
      statesWithDistricts,
      existingCityKeys,
    };
  }, [catalog]);

  const previewRows = useMemo<PreviewRow[]>(() => {
    const seenKeys = new Set<string>();

    const resolveCountry = (rawText: string, useFallback: boolean): PartyGeoCountry | null => {
      if (rawText) {
        const directId = lookups.countryById.get(rawText);
        if (directId) return directId;
        const norm = normalizeGeoName(rawText);
        return lookups.countryByNorm.get(norm) || lookups.countryByIso.get(norm) || null;
      }
      if (useFallback && fallbackCountryId) {
        return lookups.countryById.get(fallbackCountryId) || null;
      }
      return null;
    };

    const resolveState = (
      rawText: string,
      countryDoc: PartyGeoCountry | null,
      useFallback: boolean,
    ): { state: PartyGeoState | null; error?: string } => {
      if (rawText) {
        const byId = lookups.stateById.get(rawText);
        if (byId) {
          if (countryDoc && stateCountryId(byId) !== countryDoc._id) {
            return {
              state: null,
              error: `State "${byId.name}" does not belong to ${countryDoc.name}`,
            };
          }
          return { state: byId };
        }
        const norm = normalizeGeoName(rawText);
        if (countryDoc) {
          const hit =
            lookups.stateByCountryAndNorm.get(`${countryDoc._id}::${norm}`) ||
            resolver.findState(rawText, countryDoc._id) ||
            null;
          return hit
            ? { state: hit }
            : { state: null, error: `State "${rawText}" not found in ${countryDoc.name}` };
        }
        const matches = lookups.statesByNorm.get(norm) || [];
        if (matches.length === 0) {
          const aliasHit = resolver.findState(rawText);
          if (aliasHit) return { state: aliasHit };
          return { state: null, error: `State "${rawText}" not found` };
        }
        if (matches.length > 1) {
          return {
            state: null,
            error: `State "${rawText}" matches multiple countries — specify country`,
          };
        }
        return { state: matches[0] };
      }
      if (useFallback && fallbackStateId) {
        const fb = lookups.stateById.get(fallbackStateId) || null;
        if (fb && countryDoc && stateCountryId(fb) !== countryDoc._id) {
          return {
            state: null,
            error: `Default state "${fb.name}" does not belong to ${countryDoc.name}`,
          };
        }
        return { state: fb };
      }
      return { state: null };
    };

    return rawRecords.map((raw, idx): PreviewRow => {
      const rowNumber = idx + 1;
      const name = pickImportField(raw, ["name", `${entity}_name`, "city_name", "town_name"]);
      const description = pickImportField(raw, ["description", "notes"]);
      const isActiveRaw = raw.is_active ?? raw.active ?? raw.status;
      const is_active = parseImportBoolean(isActiveRaw, true);

      if (entity === "country") {
        const iso_code = pickImportField(raw, ["iso_code", "iso", "code"]).toUpperCase();
        if (!name) {
          return {
            rowNumber,
            name: "",
            iso_code,
            countryLabel: "",
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: "Missing country name",
          };
        }
        const norm = normalizeGeoName(name);
        if (lookups.countryByNorm.has(norm)) {
          return {
            rowNumber,
            name,
            iso_code,
            countryLabel: "",
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: "Already exists",
          };
        }
        if (seenKeys.has(norm)) {
          return {
            rowNumber,
            name,
            iso_code,
            countryLabel: "",
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: "Duplicate in file",
          };
        }
        seenKeys.add(norm);
        return {
          rowNumber,
          name,
          iso_code,
          countryLabel: "",
          stateLabel: "",
          districtLabel: "",
          description,
          is_active,
          status: "ready",
          payload: {
            name,
            iso_code: iso_code || undefined,
            description: description || undefined,
            is_active,
          },
        };
      }

      if (entity === "state") {
        const countryText = pickImportField(raw, ["country", "country_name", "country_id"]);
        const countryDoc = resolveCountry(countryText, true);
        if (!name) {
          return {
            rowNumber,
            name: "",
            countryLabel: countryDoc?.name || countryText,
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: "Missing state name",
          };
        }
        if (!countryDoc) {
          return {
            rowNumber,
            name,
            countryLabel: countryText,
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: countryText ? `Country "${countryText}" not found` : "Missing country",
          };
        }
        const key = `${countryDoc._id}::${normalizeGeoName(name)}`;
        if (lookups.stateByCountryAndNorm.has(key)) {
          return {
            rowNumber,
            name,
            countryLabel: countryDoc.name,
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: `Already exists in ${countryDoc.name}`,
          };
        }
        if (seenKeys.has(key)) {
          return {
            rowNumber,
            name,
            countryLabel: countryDoc.name,
            stateLabel: "",
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: "Duplicate in file",
          };
        }
        seenKeys.add(key);
        return {
          rowNumber,
          name,
          countryLabel: countryDoc.name,
          stateLabel: "",
          districtLabel: "",
          description,
          is_active,
          status: "ready",
          payload: {
            name,
            country: countryDoc._id,
            description: description || undefined,
            is_active,
          },
        };
      }

      if (entity === "district") {
        const countryText = pickImportField(raw, ["country", "country_name", "country_id"]);
        const stateText = pickImportField(raw, ["state", "state_name", "state_id"]);
        const code = pickImportField(raw, ["code", "district_code"]).toUpperCase();

        const countryDoc = countryText
          ? resolveCountry(countryText, false)
          : !stateText && fallbackCountryId
            ? resolveCountry("", true)
            : null;

        if (countryText && !countryDoc) {
          return {
            rowNumber,
            name,
            code,
            countryLabel: countryText,
            stateLabel: stateText,
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: `Country "${countryText}" not found`,
          };
        }

        const { state: stateDoc, error: stateError } = resolveState(stateText, countryDoc, true);
        const resolvedCountryName =
          countryDoc?.name ||
          (stateDoc ? lookups.countryById.get(stateCountryId(stateDoc))?.name || "" : countryText);

        if (!name) {
          return {
            rowNumber,
            name: "",
            code,
            countryLabel: resolvedCountryName,
            stateLabel: stateDoc?.name || stateText,
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: "Missing district name",
          };
        }
        if (!stateDoc) {
          return {
            rowNumber,
            name,
            code,
            countryLabel: resolvedCountryName,
            stateLabel: stateText,
            districtLabel: "",
            description,
            is_active,
            status: "invalid",
            reason: stateError || "Missing state",
          };
        }

        const key = `${stateDoc._id}::${normalizeGeoName(name)}`;
        if (lookups.districtByStateAndNorm.has(key)) {
          return {
            rowNumber,
            name,
            code,
            countryLabel: resolvedCountryName,
            stateLabel: stateDoc.name,
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: `Already exists in ${stateDoc.name}`,
          };
        }
        if (seenKeys.has(key)) {
          return {
            rowNumber,
            name,
            code,
            countryLabel: resolvedCountryName,
            stateLabel: stateDoc.name,
            districtLabel: "",
            description,
            is_active,
            status: "skip",
            reason: "Duplicate in file",
          };
        }
        seenKeys.add(key);
        return {
          rowNumber,
          name,
          code,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc.name,
          districtLabel: "",
          description,
          is_active,
          status: "ready",
          payload: {
            name,
            state: stateDoc._id,
            code: code || undefined,
            description: description || undefined,
            is_active,
          },
        };
      }

      // entity === "city"
      const countryText = pickImportField(raw, ["country", "country_name", "country_id"]);
      const stateText = pickImportField(raw, ["state", "state_name", "state_id"]);
      const districtText = pickImportField(raw, ["district", "district_name", "district_id"]);
      const localityRaw = (
        pickImportField(raw, ["locality_type", "type"]) || "city"
      ).toLowerCase();
      const localityValid = VALID_LOCALITY_TYPES.has(localityRaw);
      const locality_type = (localityValid ? localityRaw : "city") as "city" | "town" | "other";

      const countryDoc = countryText
        ? resolveCountry(countryText, false)
        : !stateText && !districtText && fallbackCountryId
          ? resolveCountry("", true)
          : null;

      if (countryText && !countryDoc) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: countryText,
          stateLabel: stateText,
          districtLabel: districtText,
          description,
          is_active,
          status: "invalid",
          reason: `Country "${countryText}" not found`,
        };
      }

      const { state: initialStateDoc, error: stateError } = resolveState(
        stateText,
        countryDoc,
        !districtText,
      );
      if (stateText && !initialStateDoc) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: countryDoc?.name || countryText,
          stateLabel: stateText,
          districtLabel: districtText,
          description,
          is_active,
          status: "invalid",
          reason: stateError || `State "${stateText}" not found`,
        };
      }

      let stateDoc = initialStateDoc;
      let districtDoc: PartyGeoDistrict | null = null;
      let districtError = "";

      if (districtText) {
        const byId = lookups.districtById.get(districtText);
        if (byId) {
          if (stateDoc && districtStateId(byId) !== stateDoc._id) {
            districtError = `District "${byId.name}" does not belong to ${stateDoc.name}`;
          } else {
            districtDoc = byId;
            if (!stateDoc) stateDoc = lookups.stateById.get(districtStateId(byId)) || null;
          }
        } else {
          const dNorm = normalizeGeoName(districtText);
          if (stateDoc) {
            districtDoc =
              lookups.districtByStateAndNorm.get(`${stateDoc._id}::${dNorm}`) ||
              resolver.findDistrict(districtText, stateDoc._id) ||
              null;
            if (!districtDoc) {
              districtError = `District "${districtText}" not found in ${stateDoc.name}`;
            }
          } else {
            const matches = lookups.districtsByNorm.get(dNorm) || [];
            if (matches.length === 0) {
              districtError = `District "${districtText}" not found`;
            } else if (matches.length > 1) {
              districtError = `District "${districtText}" matches multiple states — specify state`;
            } else {
              districtDoc = matches[0];
              stateDoc = lookups.stateById.get(districtStateId(districtDoc)) || null;
            }
          }
        }
      } else if (fallbackDistrictId) {
        const fbDist = lookups.districtById.get(fallbackDistrictId) || null;
        if (fbDist && (!stateDoc || districtStateId(fbDist) === stateDoc._id)) {
          districtDoc = fbDist;
          if (!stateDoc) stateDoc = lookups.stateById.get(districtStateId(fbDist)) || null;
        }
      }

      const resolvedCountryName =
        countryDoc?.name ||
        (stateDoc ? lookups.countryById.get(stateCountryId(stateDoc))?.name || "" : countryText);

      if (!name) {
        return {
          rowNumber,
          name: "",
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc?.name || stateText,
          districtLabel: districtDoc?.name || districtText,
          description,
          is_active,
          status: "invalid",
          reason: "Missing city / town name",
        };
      }

      if (!localityValid) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc?.name || stateText,
          districtLabel: districtDoc?.name || districtText,
          description,
          is_active,
          status: "invalid",
          reason: `Invalid type "${localityRaw}" (use city, town, or other)`,
        };
      }

      if (districtError) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc?.name || stateText,
          districtLabel: districtText,
          description,
          is_active,
          status: "invalid",
          reason: districtError,
        };
      }

      if (!stateDoc) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateText,
          districtLabel: districtDoc?.name || districtText,
          description,
          is_active,
          status: "invalid",
          reason: "Missing state",
        };
      }

      if (!districtDoc && lookups.statesWithDistricts.has(stateDoc._id)) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc.name,
          districtLabel: "",
          description,
          is_active,
          status: "invalid",
          reason: `District is required for ${stateDoc.name}`,
        };
      }

      const norm = normalizeGeoName(name);
      const key = districtDoc ? `d::${districtDoc._id}::${norm}` : `s::${stateDoc._id}::${norm}`;
      const scopeLabel = districtDoc ? districtDoc.name : stateDoc.name;

      if (lookups.existingCityKeys.has(key)) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc.name,
          districtLabel: districtDoc?.name || "",
          description,
          is_active,
          status: "skip",
          reason: `Already exists in ${scopeLabel}`,
        };
      }

      if (seenKeys.has(key)) {
        return {
          rowNumber,
          name,
          locality_type,
          countryLabel: resolvedCountryName,
          stateLabel: stateDoc.name,
          districtLabel: districtDoc?.name || "",
          description,
          is_active,
          status: "skip",
          reason: "Duplicate in file",
        };
      }

      seenKeys.add(key);
      return {
        rowNumber,
        name,
        locality_type,
        countryLabel: resolvedCountryName,
        stateLabel: stateDoc.name,
        districtLabel: districtDoc?.name || "",
        description,
        is_active,
        status: "ready",
        payload: {
          name,
          state: stateDoc._id,
          district: districtDoc ? districtDoc._id : null,
          locality_type,
          description: description || undefined,
          is_active,
        },
      };
    });
  }, [rawRecords, entity, lookups, resolver, fallbackCountryId, fallbackStateId, fallbackDistrictId]);

  const stats = useMemo(() => {
    let ready = 0;
    let skip = 0;
    let invalid = 0;
    for (const r of previewRows) {
      if (r.status === "ready") ready++;
      else if (r.status === "skip") skip++;
      else invalid++;
    }
    const uploadBatches = batchCount(new Array(ready), BULK_GEO_UPLOAD_BATCH_SIZE);
    return { total: previewRows.length, ready, skip, invalid, uploadBatches };
  }, [previewRows]);

  const handleFileChange = useCallback((selectedFile: File) => {
    if (!selectedFile) return;
    if (selectedFile.size > MAX_GEO_BULK_FILE_BYTES) {
      toast.error("File exceeds 5MB limit. Please split into smaller files.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result;
      if (typeof text !== "string") return;
      try {
        const records = parseGeoImportFileText(selectedFile.name, text);
        if (records.length === 0) {
          toast.error("No data rows found in file.");
          return;
        }
        setFile(selectedFile);
        setRawRecords(records);
        setSummary(null);
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Failed to parse file. Ensure it is valid CSV or JSON.",
        );
        setFile(null);
        setRawRecords([]);
      }
    };
    reader.readAsText(selectedFile);
  }, []);

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragActive(false);
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFileChange(e.dataTransfer.files[0]);
      }
    },
    [handleFileChange],
  );

  const handleUpload = useCallback(async () => {
    if (!mayBulkManage) {
      toast.error("Bulk upload is allowed for Admin and Finance users only.");
      return;
    }

    const readyRows = previewRows.filter((r) => r.status === "ready" && r.payload);
    if (readyRows.length === 0) {
      toast.error(`No new valid ${meta.plural} to upload.`);
      return;
    }

    try {
      const batchResults = await runBatchesCollect<PreviewRow, GeoBulkCreateResult>(
        readyRows,
        async (batch) => {
          const payloads = batch.map((r) => r.payload);
          if (entity === "country") {
            return await bulkCreateCountries(payloads as PartyCountryBulkInput[]).unwrap();
          }
          if (entity === "state") {
            return await bulkCreateStates(payloads as PartyStateBulkInput[]).unwrap();
          }
          if (entity === "district") {
            return await bulkCreateDistricts(payloads as PartyDistrictBulkInput[]).unwrap();
          }
          return await bulkCreateCities(payloads as PartyCityBulkInput[]).unwrap();
        },
        {
          batchSize: BULK_GEO_UPLOAD_BATCH_SIZE,
          onProgress: (current, total) => setUploadBatch({ current, total }),
        },
      );

      setUploadBatch(null);

      let createdCount = 0;
      const issues: UploadSummary["issues"] = [];

      // Include client-detected skipped/invalid rows in the complete report
      for (const r of previewRows) {
        if (r.status === "skip") {
          issues.push({
            type: "skipped",
            rowNumber: r.rowNumber,
            name: r.name,
            reason: r.reason || "Skipped",
          });
        } else if (r.status === "invalid") {
          issues.push({
            type: "failed",
            rowNumber: r.rowNumber,
            name: r.name,
            reason: r.reason || "Invalid row",
          });
        }
      }

      batchResults.forEach((res, batchIdx) => {
        createdCount += res.createdCount || 0;
        const batchStart = batchIdx * BULK_GEO_UPLOAD_BATCH_SIZE;
        for (const s of res.skipped || []) {
          const origRow = readyRows[batchStart + s.index];
          issues.push({
            type: "skipped",
            rowNumber: origRow ? origRow.rowNumber : batchStart + s.index + 1,
            name: s.name,
            reason: s.reason,
          });
        }
        for (const f of res.failed || []) {
          const origRow = readyRows[batchStart + f.index];
          issues.push({
            type: "failed",
            rowNumber: origRow ? origRow.rowNumber : batchStart + f.index + 1,
            name: f.name,
            reason: f.reason,
          });
        }
      });

      issues.sort((a, b) => a.rowNumber - b.rowNumber);

      if (createdCount > 0) {
        onSuccess();
      }

      if (issues.length === 0) {
        toast.success(`Successfully imported ${createdCount} ${meta.plural}!`);
        onClose();
        return;
      }

      const skippedCount = issues.filter((i) => i.type === "skipped").length;
      const failedCount = issues.filter((i) => i.type === "failed").length;
      setSummary({ createdCount, skippedCount, failedCount, issues });

      if (createdCount > 0) {
        toast.success(
          `Imported ${createdCount} ${meta.plural} (${skippedCount} skipped, ${failedCount} failed).`,
        );
      } else {
        toast.error(`No ${meta.plural} were imported. Review the issues below.`);
      }
    } catch (err) {
      setUploadBatch(null);
      toast.error(mutationRejectedMessage(err));
    }
  }, [
    mayBulkManage,
    previewRows,
    meta.plural,
    entity,
    bulkCreateCountries,
    bulkCreateStates,
    bulkCreateDistricts,
    bulkCreateCities,
    onSuccess,
    onClose,
  ]);

  if (!open) return null;

  const inputId = `file-input-party-geo-${entity}`;

  return (
    <LargeModalPortal>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
        role="presentation"
        onClick={() => !isUploading && onClose()}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-upload-geo-title"
          className="flex max-h-[min(90dvh,760px)] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-xl dark:border-white/10 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200/90 px-5 py-4 dark:border-white/10">
            <div>
              <h2
                id="bulk-upload-geo-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-50"
              >
                {meta.title}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{meta.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isUploading}
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-slate-100 cursor-pointer"
              aria-label="Close"
            >
              ✕
            </button>
          </div>

          {/* Body */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
            {summary ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200/90 bg-slate-50/70 p-4 dark:border-white/10 dark:bg-slate-950/40">
                  <div className="flex items-start gap-2.5">
                    {summary.createdCount > 0 ? (
                      <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
                    )}
                    <div className="text-xs">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Import completed
                      </p>
                      <p className="mt-1 flex flex-wrap gap-3 text-slate-600 dark:text-slate-400">
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Created: {summary.createdCount}
                        </span>
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          Skipped: {summary.skippedCount}
                        </span>
                        <span className="font-semibold text-rose-700 dark:text-rose-400">
                          Failed: {summary.failedCount}
                        </span>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadGeoBulkIssuesCsv(entity, summary.issues)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-white/15 dark:bg-slate-900 dark:text-slate-200 cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    Download Issues CSV
                  </button>
                </div>

                <div className="max-h-[340px] overflow-auto rounded-lg border border-slate-200/90 dark:border-white/10">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 border-b border-slate-200/90 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-slate-950 dark:text-slate-400">
                      <tr>
                        <th className="px-3 py-2 font-medium">Row</th>
                        <th className="px-3 py-2 font-medium">Name</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                      {summary.issues.map((issue, idx) => (
                        <tr key={`${issue.rowNumber}-${idx}`}>
                          <td className="px-3 py-2 font-mono text-slate-500">#{issue.rowNumber}</td>
                          <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                            {issue.name || "—"}
                          </td>
                          <td className="px-3 py-2">
                            {issue.type === "skipped" ? (
                              <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                                Skipped
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                                Failed
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {issue.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <>
                {/* Instructions + template download */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50/50 p-3.5 dark:border-blue-950/40 dark:bg-blue-950/10">
                  <div className="max-w-xl space-y-1 text-xs text-blue-900 dark:text-blue-200">
                    <span className="block font-semibold">How it works:</span>
                    <p>
                      Required:{" "}
                      {meta.requiredCols.map((col, idx) => (
                        <span key={col}>
                          {idx > 0 ? ", " : ""}
                          <code className="rounded bg-blue-100/80 px-1 py-0.5 font-mono dark:bg-blue-950">
                            {col}
                          </code>
                        </span>
                      ))}
                    </p>
                    <p>
                      Optional:{" "}
                      {meta.optionalCols.map((col, idx) => (
                        <span key={col}>
                          {idx > 0 ? ", " : ""}
                          <code className="rounded bg-blue-100/80 px-1 py-0.5 font-mono dark:bg-blue-950">
                            {col}
                          </code>
                        </span>
                      ))}
                    </p>
                    <p>
                      Existing {meta.plural} are automatically skipped. Large files upload in batches
                      of {BULK_GEO_UPLOAD_BATCH_SIZE} rows.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadGeoTemplateCsv(entity)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600/90 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-600 cursor-pointer"
                  >
                    <Download className="size-3.5" />
                    Download Template CSV
                  </button>
                </div>

                {/* Optional default parent selectors (State / District / City) */}
                {entity !== "country" && (
                  <div className="rounded-lg border border-slate-200/90 bg-slate-50/60 p-3.5 dark:border-white/10 dark:bg-slate-950/30">
                    <p className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      Optional Default Parent (applied to rows where parent column is blank)
                    </p>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-slate-500">
                          Default Country
                        </label>
                        <select
                          value={fallbackCountryId}
                          onChange={(e) => {
                            setFallbackCountryId(e.target.value);
                            setFallbackStateId("");
                            setFallbackDistrictId("");
                          }}
                          disabled={catalogLoading}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900"
                        >
                          <option value="">None (use file column)</option>
                          {catalog.countries.map((c) => (
                            <option key={c._id} value={c._id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {(entity === "district" || entity === "city") && (
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-500">
                            Default State
                          </label>
                          <select
                            value={fallbackStateId}
                            onChange={(e) => {
                              setFallbackStateId(e.target.value);
                              setFallbackDistrictId("");
                            }}
                            disabled={catalogLoading}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900"
                          >
                            <option value="">None (use file column)</option>
                            {defaultStateOptions.map((s) => (
                              <option key={s._id} value={s._id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {entity === "city" && (
                        <div>
                          <label className="mb-1 block text-[11px] font-medium text-slate-500">
                            Default District
                          </label>
                          <select
                            value={fallbackDistrictId}
                            onChange={(e) => setFallbackDistrictId(e.target.value)}
                            disabled={catalogLoading}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-white/10 dark:bg-slate-900"
                          >
                            <option value="">None (use file column)</option>
                            {defaultDistrictOptions.map((d) => (
                              <option key={d._id} value={d._id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* File dropzone or preview */}
                {!file ? (
                  <div
                    onDragEnter={handleDrag}
                    onDragOver={handleDrag}
                    onDragLeave={handleDrag}
                    onDrop={handleDrop}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-12 transition ${
                      dragActive
                        ? "border-blue-500 bg-blue-50/30 dark:border-blue-500/80 dark:bg-blue-950/10"
                        : "border-slate-300 hover:border-slate-400 dark:border-white/15 dark:hover:border-slate-700"
                    }`}
                    onClick={() => document.getElementById(inputId)?.click()}
                  >
                    <input
                      id={inputId}
                      type="file"
                      accept=".csv,.json"
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          handleFileChange(e.target.files[0]);
                        }
                        e.target.value = "";
                      }}
                    />
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-lg border border-slate-200/70 bg-slate-50 text-slate-400 dark:border-white/10 dark:bg-slate-950">
                      <Upload className="size-5" />
                    </div>
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Drag &amp; drop CSV or JSON here, or{" "}
                      <span className="text-blue-600 underline dark:text-blue-400">browse</span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Supports .csv or .json (max 5MB)
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between rounded-lg border border-slate-200/90 p-3 dark:border-white/10 dark:bg-slate-950/30">
                      <div className="flex items-center gap-3">
                        <FileSpreadsheet className="size-5 text-blue-600 dark:text-blue-400" />
                        <div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {file.name}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {(file.size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isUploading}
                        onClick={() => {
                          setFile(null);
                          setRawRecords([]);
                        }}
                        className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/5 dark:hover:text-slate-200 cursor-pointer"
                      >
                        Clear File
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
                      <span className="text-slate-600 dark:text-slate-400">
                        Total Parsed:{" "}
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {stats.total}
                        </span>
                      </span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        ● Ready: <span className="font-bold">{stats.ready}</span>
                      </span>
                      {stats.skip > 0 && (
                        <span className="text-amber-600 dark:text-amber-400">
                          ● Will Skip: <span className="font-bold">{stats.skip}</span>
                        </span>
                      )}
                      {stats.invalid > 0 && (
                        <span className="text-rose-600 dark:text-rose-400">
                          ● Invalid: <span className="font-bold">{stats.invalid}</span>
                        </span>
                      )}
                      {stats.ready > 0 && stats.uploadBatches > 1 && (
                        <span className="text-blue-600 dark:text-blue-400">
                          ● Batches: <span className="font-bold">{stats.uploadBatches}</span>
                        </span>
                      )}
                    </div>

                    <div className="max-h-[300px] overflow-auto rounded-lg border border-slate-200/90 dark:border-white/10">
                      <table className="w-full text-left text-xs">
                        <thead className="sticky top-0 border-b border-slate-200/90 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-slate-950 dark:text-slate-400">
                          <tr>
                            <th className="px-3 py-2 font-medium">#</th>
                            <th className="px-3 py-2 font-medium">Name</th>
                            {entity === "country" && <th className="px-3 py-2 font-medium">ISO</th>}
                            {entity === "district" && (
                              <th className="px-3 py-2 font-medium">Code</th>
                            )}
                            {entity === "city" && <th className="px-3 py-2 font-medium">Type</th>}
                            {entity === "city" && (
                              <th className="px-3 py-2 font-medium">District</th>
                            )}
                            {(entity === "district" || entity === "city") && (
                              <th className="px-3 py-2 font-medium">State</th>
                            )}
                            {entity !== "country" && (
                              <th className="px-3 py-2 font-medium">Country</th>
                            )}
                            <th className="px-3 py-2 font-medium">Active</th>
                            <th className="px-3 py-2 font-medium">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                          {previewRows.slice(0, 200).map((row) => (
                            <tr
                              key={row.rowNumber}
                              className={
                                row.status === "invalid"
                                  ? "bg-rose-50/30 dark:bg-rose-950/10"
                                  : row.status === "skip"
                                    ? "bg-amber-50/30 dark:bg-amber-950/10"
                                    : "bg-white dark:bg-slate-900"
                              }
                            >
                              <td className="px-3 py-2 font-mono text-slate-400">
                                {row.rowNumber}
                              </td>
                              <td className="max-w-[180px] truncate px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                                {row.name || "— (Missing)"}
                              </td>
                              {entity === "country" && (
                                <td className="px-3 py-2 font-mono text-slate-500">
                                  {row.iso_code || "—"}
                                </td>
                              )}
                              {entity === "district" && (
                                <td className="px-3 py-2 font-mono text-slate-500">
                                  {row.code || "—"}
                                </td>
                              )}
                              {entity === "city" && (
                                <td className="px-3 py-2 capitalize text-slate-600 dark:text-slate-300">
                                  {row.locality_type || "city"}
                                </td>
                              )}
                              {entity === "city" && (
                                <td className="max-w-[140px] truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                                  {row.districtLabel || "—"}
                                </td>
                              )}
                              {(entity === "district" || entity === "city") && (
                                <td className="max-w-[140px] truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                                  {row.stateLabel || "—"}
                                </td>
                              )}
                              {entity !== "country" && (
                                <td className="max-w-[120px] truncate px-3 py-2 text-slate-600 dark:text-slate-300">
                                  {row.countryLabel || "—"}
                                </td>
                              )}
                              <td className="px-3 py-2 text-slate-500">
                                {row.is_active ? "Yes" : "No"}
                              </td>
                              <td className="px-3 py-2">
                                {row.status === "ready" && (
                                  <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">
                                    Ready
                                  </span>
                                )}
                                {row.status === "skip" && (
                                  <span
                                    className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300"
                                    title={row.reason}
                                  >
                                    Skip: {row.reason}
                                  </span>
                                )}
                                {row.status === "invalid" && (
                                  <span
                                    className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 dark:bg-rose-500/10 dark:text-rose-300"
                                    title={row.reason}
                                  >
                                    Invalid: {row.reason}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {previewRows.length > 200 && (
                        <div className="border-t border-slate-200/80 bg-slate-50 px-3 py-2 text-center text-[11px] text-slate-500 dark:border-white/10 dark:bg-slate-950">
                          Showing first 200 of {previewRows.length} rows. All {stats.ready} ready
                          rows will be imported.
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 border-t border-slate-200/90 px-5 py-3.5 dark:border-white/10">
            {summary ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 cursor-pointer"
              >
                Done
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isUploading}
                  className={btnSecondaryClass}
                >
                  Cancel
                </button>
                {file && stats.ready > 0 && mayBulkManage && (
                  <button
                    type="button"
                    onClick={() => void handleUpload()}
                    disabled={isUploading || catalogLoading || stats.ready === 0}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-400 cursor-pointer"
                  >
                    {isUploading
                      ? uploadBatch
                        ? `Uploading batch ${uploadBatch.current}/${uploadBatch.total}…`
                        : "Uploading…"
                      : `Import ${stats.ready} ${meta.plural}`}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </LargeModalPortal>
  );
}
