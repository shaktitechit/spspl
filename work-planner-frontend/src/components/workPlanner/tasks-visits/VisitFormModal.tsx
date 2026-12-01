"use client";

import { useEffect, useRef, useState, useMemo } from "react";
import {
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Info,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
  UserCheck,
  Users,
  MapPin,
  X,
} from "lucide-react";
import type { WorkPlanVisitPartyType, WorkPlanVisitRecord } from "@/types/workPlanner";
import type { PartyRecord } from "@/types/party";
import type { LeadRecord } from "@/types/lead";
import type { PowerFacility, PowerEnquiry } from "@/types/powerApp";
import {
  useGetPartiesQuery,
  useGetPartyCountriesQuery,
  useGetPartyStatesQuery,
  useGetPartyDistrictsQuery,
  useGetPartyCitiesQuery,
} from "@/store/api/partyApiSlice";
import { dedupeGeoParts } from "@/lib/partyGeo";
import { useGetLeadsQuery } from "@/store/api/leadsApiSlice";
import {
  useGetPowerFacilitiesQuery,
  useGetPowerEnquiriesQuery,
} from "@/store/api/powerAppApiSlice";
import { useGetUsersQuery } from "@/store/api/authApiSlice";
import { useGetMyTeamQuery, useGetPlansQuery } from "@/store/api/workPlannerApiSlice";
import {
  isWpAdmin,
  isWpManager,
  isWpElevated,
  isPowerAuditUser,
  hasWorkPlannerPortalAccess,
  readSessionFromStorage,
} from "@/utils/authStorage";
import { formatPlanDate, formatAuditUser, formatDateTime } from "../shared/workPlanUtils";
import { QuickAddPartyModal } from "@/components/portal/shared/parties/modals/QuickAddPartyModal";
import { SearchableSelect } from "@/components/portal/shared/parties/components/SearchableSelect";
import PartyCountryDetailModal from "@/components/portal/shared/parties/modals/PartyCountryDetailModal";
import PartyStateDetailModal from "@/components/portal/shared/parties/modals/PartyStateDetailModal";
import PartyDistrictDetailModal from "@/components/portal/shared/parties/modals/PartyDistrictDetailModal";
import PartyCityDetailModal from "@/components/portal/shared/parties/modals/PartyCityDetailModal";
import { toast } from "@/lib/toast";

export type VisitFormModalProps = {
  open: boolean;
  mode: "create" | "edit";
  initial?: WorkPlanVisitRecord | null;
  planDate?: string | null;
  /** Assigned executive on the parent work plan — used to scope Existing Leads search & assignment. */
  salesUserId?: string | null;
  /** ID of the plan owner — used to determine if current user is the senior */
  planOwnerId?: string | null;
  defaultCountryId?: string;
  defaultCountryName?: string;
  defaultStateId?: string;
  defaultStateName?: string;
  defaultDistrictId?: string;
  defaultDistrictName?: string;
  defaultDistrictIds?: string[];
  defaultDistrictNames?: string[];
  defaultCityId?: string;
  defaultCityName?: string;
  defaultCityIds?: string[];
  defaultCityNames?: string[];
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (body: Record<string, unknown>) => void | Promise<void>;
};

interface ExecutiveUser {
  _id: string;
  id?: string;
  name: string;
  email: string;
  department?: string;
  portals?: Array<{
    portal_code?: string;
    portal?: { code?: string };
    code?: string;
    access_roles?: string[];
  }>;
}

function hasWorkPlannerAccess(u: ExecutiveUser | any, sessionUserId?: string): boolean {
  if (!u) return false;
  const uId = String(u._id || u.id || "");
  if (sessionUserId && uId === String(sessionUserId)) return true;
  return hasWorkPlannerPortalAccess(u);
}

const PARTY_TYPE_OPTIONS: Array<{ value: WorkPlanVisitPartyType; label: string }> = [
  { value: "existing", label: "Existing Party" },
  { value: "existing_lead", label: "Existing Leads" },
];

const inputClass =
  "w-full rounded-lg border border-border bg-surface-muted px-3 py-2 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60";
const labelClass = "mb-1.5 block text-xs font-medium text-muted";

function ymdFromPlanDate(planDate?: string | null): string {
  if (!planDate) return "";
  const trimmed = String(planDate).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const d = new Date(trimmed);
  if (isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function timeFromIso(value?: string | null): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function combinePlanDateAndTime(
  planDate: string | undefined | null,
  time: string,
): string | undefined {
  if (!time) return undefined;
  const ymd = ymdFromPlanDate(planDate) || new Date().toISOString().slice(0, 10);
  const normalizedTime = time.length === 5 ? `${time}:00` : time;
  const local = new Date(`${ymd}T${normalizedTime}`);
  if (isNaN(local.getTime())) {
    const d = new Date(time);
    if (!isNaN(d.getTime())) return d.toISOString();
    return time;
  }
  return local.toISOString();
}

function partyNameOf(visit?: WorkPlanVisitRecord | null): string {
  if (!visit) return "";
  if (visit.party_name) return visit.party_name;
  if (typeof visit.party === "object" && visit.party?.party_name) return visit.party.party_name;
  return "";
}

function formatPartyAddress(party: PartyRecord): string {
  if (party.billing_address) {
    const b = party.billing_address as any;
    const parts = [
      b.address_line_1 || b.street,
      ...dedupeGeoParts([b.city, b.district || party.district, b.state || party.state]),
      b.pincode,
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(", ");
  }
  if (party.shipping_address) {
    const s = party.shipping_address as any;
    const parts = [
      s.address_line_1 || s.street,
      ...dedupeGeoParts([s.city, s.district || party.district, s.state || party.state]),
      s.pincode,
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(", ");
  }
  return dedupeGeoParts([party.city, party.district, party.state]).join(", ");
}

function formatLeadAddress(lead: LeadRecord): string {
  const addr = lead.billing_address;
  if (!addr) return "";
  const parts = [
    addr.address_line_1,
    addr.address_line_2,
    ...dedupeGeoParts([addr.city, addr.district, addr.state]),
    addr.pincode,
  ].filter(Boolean);
  return parts.join(", ");
}

function leadDisplayName(lead: LeadRecord): string {
  return lead.company_name?.trim() || lead.name?.trim() || lead.lead_no || "Lead";
}

function primaryLeadContact(lead: LeadRecord) {
  const contacts = lead.contacts || [];
  return contacts.find((c) => c.is_primary) || contacts[0];
}

interface ContactFormItem {
  id: string;
  contact_person: string;
  contact_number: string;
  contact_email: string;
  designation?: string;
}

export function VisitFormModal({
  open,
  mode,
  initial,
  planDate,
  salesUserId,
  planOwnerId = null,
  defaultCountryId,
  defaultCountryName,
  defaultStateId,
  defaultStateName,
  defaultDistrictId,
  defaultDistrictName,
  defaultDistrictIds = [],
  defaultDistrictNames = [],
  defaultCityId,
  defaultCityName,
  defaultCityIds = [],
  defaultCityNames = [],
  isSaving,
  onClose,
  onSubmit,
}: VisitFormModalProps) {
  const sessionUser = useMemo(() => readSessionFromStorage()?.user, []);
  const sessionUserId = sessionUser?._id || (sessionUser as { id?: string })?.id || "";
  const adminRole = isWpAdmin(sessionUser);
  const managerRole = isWpManager(sessionUser);
  const elevatedRole = isWpElevated(sessionUser);
  const itemOwnerId = String(
    planOwnerId ||
    (initial as any)?.sales_user?._id ||
    (initial as any)?.sales_user ||
    sessionUserId ||
    ""
  );
  const isSelf = Boolean(sessionUserId && itemOwnerId && String(sessionUserId) === String(itemOwnerId));
  const isSeniorViewing = elevatedRole && !isSelf;

  // Queries for allowed executives
  const { data: usersData } = useGetUsersQuery(undefined, { skip: !open || !adminRole });
  const { data: myTeamData } = useGetMyTeamQuery(undefined, { skip: !open || adminRole || !managerRole });

  const allUsers = useMemo<ExecutiveUser[]>(() => {
    if (adminRole) return (usersData as ExecutiveUser[]) || [];
    const list: ExecutiveUser[] = [];
    const seen = new Set<string>();

    const addUser = (u: any) => {
      if (!u) return;
      const id = String(u._id || u.id || "");
      if (id && !seen.has(id)) {
        seen.add(id);
        list.push(u as ExecutiveUser);
      }
    };

    if (sessionUser) addUser(sessionUser);
    if (Array.isArray(myTeamData?.members)) {
      myTeamData.members.forEach(addUser);
    }
    if (Array.isArray(myTeamData?.edges)) {
      myTeamData.edges.forEach((e: any) => {
        if (e.manager) addUser(e.manager);
        if (e.user) addUser(e.user);
      });
    }
    return list;
  }, [adminRole, usersData, sessionUser, myTeamData]);

  // Allowed Executives for assignment:
  // - Admin: all portal members with work_planner access
  // - Manager: himself + executives reporting to him
  // - Executive: himself only
  const allowedExecutives = useMemo<ExecutiveUser[]>(() => {
    if (!elevatedRole) {
      if (!sessionUser) return [];
      return [
        {
          _id: sessionUserId,
          id: sessionUserId,
          name: `${sessionUser.name} (Self)`,
          email: sessionUser.email,
          department: sessionUser.department,
        },
      ];
    }

    if (adminRole) {
      const list = allUsers.filter((u) => hasWorkPlannerAccess(u, sessionUserId));
      if (salesUserId && !list.some((u) => String(u._id || u.id || "") === String(salesUserId))) {
        const found = allUsers.find((u) => String(u._id || u.id || "") === String(salesUserId));
        if (found) list.push(found);
      }
      return list;
    }

    const myTeamMembers = (myTeamData?.members || []) as Array<{ _id?: string; id?: string }>;
    const teamIdSet = new Set<string>(
      myTeamMembers.map((m) => String(m._id || m.id || ""))
    );
    if (sessionUserId) {
      teamIdSet.add(String(sessionUserId));
    }
    if (salesUserId) {
      teamIdSet.add(String(salesUserId));
    }
    return allUsers.filter((u) => teamIdSet.has(String(u._id || u.id || "")));
  }, [allUsers, sessionUser, sessionUserId, adminRole, elevatedRole, myTeamData, salesUserId]);

  // Modal internal editable states
  const [internalPlanDate, setInternalPlanDate] = useState<string>(
    () => ymdFromPlanDate(planDate) || new Date().toISOString().slice(0, 10)
  );
  const [internalSalesUserId, setInternalSalesUserId] = useState<string>(
    () => salesUserId || sessionUserId || ""
  );

  const effectiveSalesUserId = internalSalesUserId || sessionUserId || "";
  const { data: plansData, isFetching: isCheckingPlan } = useGetPlansQuery(
    {
      sales_user: effectiveSalesUserId,
      date: internalPlanDate,
      limit: 1,
    },
    { skip: !open || !internalPlanDate || !effectiveSalesUserId }
  );

  const existingPlan = useMemo(() => {
    const list = plansData?.data || [];
    return list.find((p) => !(p as any).deletedAt && !String(p._id || p.id).startsWith("standalone"));
  }, [plansData]);
  const planCompleted = existingPlan?.status === "completed";

  const selectedExecutiveUser = useMemo(() => {
    return (
      allowedExecutives.find(
        (u) => String(u._id || u.id || "") === String(effectiveSalesUserId)
      ) || sessionUser
    );
  }, [allowedExecutives, effectiveSalesUserId, sessionUser]);

  const isPowerAudit = useMemo(() => {
    return isPowerAuditUser(selectedExecutiveUser) || isPowerAuditUser(sessionUser);
  }, [selectedExecutiveUser, sessionUser]);

  const partyTypeOptions = useMemo<Array<{ value: WorkPlanVisitPartyType; label: string }>>(() => {
    if (isPowerAudit) {
      return [
        { value: "facility", label: "Audit Facility" },
        { value: "enquiry", label: "Audit Enquiry" },
        { value: "existing", label: "Existing Party" },
        { value: "existing_lead", label: "Existing Leads" },
      ];
    }
    return PARTY_TYPE_OPTIONS;
  }, [isPowerAudit]);

  const [partyType, setPartyType] = useState<WorkPlanVisitPartyType>(() =>
    isPowerAudit ? "facility" : "existing"
  );
  const [selectedPartyId, setSelectedPartyId] = useState<string>("");
  const [selectedLeadId, setSelectedLeadId] = useState<string>("");
  const [partyName, setPartyName] = useState("");
  const [gstNo, setGstNo] = useState("");
  const [contacts, setContacts] = useState<ContactFormItem[]>([
    { id: "c-1", contact_person: "", contact_number: "", contact_email: "" },
  ]);

  // Quick Add Party Modal state & handlers
  const [quickPartyModalOpen, setQuickPartyModalOpen] = useState(false);
  const [quickPartyInitialName, setQuickPartyInitialName] = useState("");

  const openQuickPartyModal = (initialName = "") => {
    setQuickPartyInitialName(initialName);
    setQuickPartyModalOpen(true);
  };

  const handlePartyCreated = (created: Record<string, unknown>) => {
    const newParty =
      created && typeof created === "object" && "data" in created && created.data && typeof created.data === "object"
        ? (created.data as Record<string, unknown>)
        : created;
    if (!newParty) return;
    setPartyType("existing");
    handleSelectParty(newParty as unknown as PartyRecord);
    setQuickPartyModalOpen(false);
    setQuickPartyInitialName("");
    toast.success("Party successfully created and selected!");
  };
  const [address, setAddress] = useState("");
  const [countryId, setCountryId] = useState("");
  const [countryName, setCountryName] = useState("");
  const [stateId, setStateId] = useState("");
  const [stateName, setStateName] = useState("");
  const [districtId, setDistrictId] = useState("");
  const [districtName, setDistrictName] = useState("");
  const [cityId, setCityId] = useState("");
  const [cityName, setCityName] = useState("");

  const [countryModalOpen, setCountryModalOpen] = useState(false);
  const [stateModalOpen, setStateModalOpen] = useState(false);
  const [districtModalOpen, setDistrictModalOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [geoInitialName, setGeoInitialName] = useState("");

  const handleCountryCreated = (newCountry: any) => {
    if (!newCountry) return;
    const cId = newCountry._id || newCountry.id || "";
    const cName = newCountry.name || "";
    if (cId) {
      setCountryId(cId);
      setCountryName(cName);
      setStateId("");
      setStateName("");
      setDistrictId("");
      setDistrictName("");
      setCityId("");
      setCityName("");
      setErrors((prev) => {
        const next = { ...prev };
        delete next.country;
        delete next.state;
        delete next.district;
        delete next.city;
        return next;
      });
    }
    setCountryModalOpen(false);
    setGeoInitialName("");
  };

  const handleStateCreated = (newState: any) => {
    if (!newState) return;
    const sId = newState._id || newState.id || "";
    const sName = newState.name || "";
    if (sId) {
      setStateId(sId);
      setStateName(sName);
      setDistrictId("");
      setDistrictName("");
      setCityId("");
      setCityName("");
      setErrors((prev) => {
        const next = { ...prev };
        delete next.state;
        delete next.district;
        delete next.city;
        return next;
      });
    }
    setStateModalOpen(false);
    setGeoInitialName("");
  };

  const handleDistrictCreated = (newDistrict: any) => {
    if (!newDistrict) return;
    const dId = newDistrict._id || newDistrict.id || "";
    const dName = newDistrict.name || "";
    if (dId) {
      setDistrictId(dId);
      setDistrictName(dName);
      setCityId("");
      setCityName("");
      setErrors((prev) => {
        const next = { ...prev };
        delete next.district;
        delete next.city;
        return next;
      });
    }
    setDistrictModalOpen(false);
    setGeoInitialName("");
  };

  const handleCityCreated = (newCity: any) => {
    if (!newCity) return;
    const ciId = newCity._id || newCity.id || "";
    const ciName = newCity.name || "";
    if (ciId) {
      setCityId(ciId);
      setCityName(ciName);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.city;
        return next;
      });
    }
    setCityModalOpen(false);
    setGeoInitialName("");
  };
  const [purpose, setPurpose] = useState("");
  const [notes, setNotes] = useState("");
  const [managerRemarks, setManagerRemarks] = useState("");
  const [plannedStartTime, setPlannedStartTime] = useState("");
  const [plannedEndTime, setPlannedEndTime] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [partySearch, setPartySearch] = useState("");
  const [leadSearch, setLeadSearch] = useState("");
  const [facilitySearch, setFacilitySearch] = useState("");
  const [enquirySearch, setEnquirySearch] = useState("");
  const [partyDropdownOpen, setPartyDropdownOpen] = useState(false);
  const [leadDropdownOpen, setLeadDropdownOpen] = useState(false);
  const [facilityDropdownOpen, setFacilityDropdownOpen] = useState(false);
  const [enquiryDropdownOpen, setEnquiryDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isFacility = partyType === "facility";
  const isEnquiry = partyType === "enquiry";
  const isExistingParty = partyType === "existing";
  const isExistingLead = partyType === "existing_lead";
  const isExistingType = isFacility || isEnquiry || isExistingParty || isExistingLead;
  const assignedExecutiveId = internalSalesUserId?.trim() || "";

  const { data: partiesData = [], isLoading: isPartiesLoading } = useGetPartiesQuery(
    {
      search: partySearch.trim() || undefined,
      limit: 100,
    },
    { skip: !open || !isExistingParty }
  );

  const { data: countriesData = [], isLoading: isCountriesLoading } = useGetPartyCountriesQuery(
    { limit: 500, status: "active" },
    { skip: !open }
  );

  const { data: statesData = [], isLoading: isStatesLoading } = useGetPartyStatesQuery(
    countryId ? { country_id: countryId, limit: 1000, status: "active" } : undefined,
    { skip: !open || !countryId }
  );

  const {
    data: districtsData = [],
    isLoading: isDistrictsLoading,
    isFetching: isDistrictsFetching,
  } = useGetPartyDistrictsQuery(
    stateId ? { state_id: stateId, limit: 2000, status: "active" } : undefined,
    { skip: !open || !stateId }
  );

  const hasDistrictsForState = Boolean(stateId && districtsData.length > 0);
  const shouldFallbackToStateCities = Boolean(
    stateId && !districtId && !isDistrictsLoading && !isDistrictsFetching && districtsData.length === 0
  );

  const { data: citiesData = [], isLoading: isCitiesLoading } = useGetPartyCitiesQuery(
    districtId
      ? { district_id: districtId, limit: 5000, status: "active" }
      : shouldFallbackToStateCities
      ? { state_id: stateId, limit: 5000, status: "active" }
      : undefined,
    { skip: !open || (!districtId && !shouldFallbackToStateCities) }
  );

  // Options for SearchableSelect
  const countryOptions = useMemo(() => {
    return countriesData.map((c) => ({
      id: c._id || c.id || "",
      name: c.name,
      sublabel: c.iso_code || undefined,
    }));
  }, [countriesData]);

  const stateOptions = useMemo(() => {
    return statesData.map((s) => ({
      id: s._id || s.id || "",
      name: s.name,
      sublabel: s.code || undefined,
    }));
  }, [statesData]);

  const districtOptions = useMemo(() => {
    const suggestedIds = new Set(
      [
        ...(Array.isArray(defaultDistrictIds) ? defaultDistrictIds : []),
        defaultDistrictId,
      ].filter(Boolean)
    );
    const suggestedNames = [
      ...(Array.isArray(defaultDistrictNames) ? defaultDistrictNames : []),
      defaultDistrictName,
    ]
      .filter(Boolean)
      .map((n) => (n as string).toLowerCase().trim());

    return districtsData.map((d) => {
      const id = d._id || d.id || "";
      const isSuggested =
        suggestedIds.has(id) ||
        suggestedNames.some((n) => n === d.name.toLowerCase().trim());
      return {
        id,
        name: d.name,
        sublabel: isSuggested ? "Suggested (Plan District)" : d.code || undefined,
      };
    });
  }, [districtsData, defaultDistrictIds, defaultDistrictId, defaultDistrictNames, defaultDistrictName]);

  const cityOptions = useMemo(() => {
    const suggestedIds = new Set(
      [
        ...(Array.isArray(defaultCityIds) ? defaultCityIds : []),
        defaultCityId,
      ].filter(Boolean)
    );
    const suggestedNames = [
      ...(Array.isArray(defaultCityNames) ? defaultCityNames : []),
      defaultCityName,
    ]
      .filter(Boolean)
      .map((n) => (n as string).toLowerCase().trim());

    return citiesData.map((ci) => {
      const id = ci._id || ci.id || "";
      const isSuggested =
        suggestedIds.has(id) ||
        suggestedNames.some((n) => n === ci.name.toLowerCase().trim());
      return {
        id,
        name: ci.name,
        sublabel: isSuggested ? "Suggested (Plan City)" : undefined,
      };
    });
  }, [citiesData, defaultCityIds, defaultCityId, defaultCityNames, defaultCityName]);

  // Auto-select India by default if no country selected
  useEffect(() => {
    if (!countryId && countriesData.length > 0) {
      const targetCountry = defaultCountryName || countryName || "India";
      const india = countriesData.find(
        (c) =>
          c.name.trim().toLowerCase() === targetCountry.trim().toLowerCase() ||
          (targetCountry.trim().toLowerCase() === "india" && c.iso_code?.toUpperCase() === "IN")
      );
      if (india) {
        setCountryId(india._id || india.id || "");
        setCountryName(india.name);
      }
    }
  }, [countriesData, countryId, defaultCountryName, countryName]);

  // Match state name to state ID, or auto-select Punjab if country is India
  useEffect(() => {
    if (statesData.length > 0 && !stateId) {
      const targetStateName =
        stateName ||
        defaultStateName ||
        (!countryName || countryName.trim().toLowerCase() === "india" ? "Punjab" : "");
      if (targetStateName) {
        const sMatch = statesData.find(
          (s) => s.name.trim().toLowerCase() === targetStateName.trim().toLowerCase()
        );
        if (sMatch) {
          setStateId(sMatch._id || sMatch.id || "");
          setStateName(sMatch.name);
        }
      }
    }
  }, [statesData, stateId, stateName, defaultStateName, countryName]);

  // If stateId is set but does not belong to the currently loaded states for this country, clear it
  useEffect(() => {
    if (stateId && statesData.length > 0 && !isStatesLoading) {
      const exists = statesData.some((s) => s._id === stateId || s.id === stateId);
      if (!exists) {
        setStateId("");
        setStateName("");
        setDistrictId("");
        setDistrictName("");
        setCityId("");
        setCityName("");
      }
    }
  }, [statesData, stateId, isStatesLoading]);

  // Match district name to district ID if set by text from Party, Lead, or Plan default
  useEffect(() => {
    if (districtName && !districtId && districtsData.length > 0) {
      const dMatch = districtsData.find(
        (d) => d.name.trim().toLowerCase() === districtName.trim().toLowerCase()
      );
      if (dMatch) {
        setDistrictId(dMatch._id || dMatch.id || "");
      }
    }
  }, [districtsData, districtName, districtId]);

  // If districtId is set but does not belong to the currently loaded districts for this state, clear it
  useEffect(() => {
    if (districtId && districtsData.length > 0 && !isDistrictsLoading && !isDistrictsFetching) {
      const exists = districtsData.some((d) => d._id === districtId || d.id === districtId);
      if (!exists) {
        setDistrictId("");
        setDistrictName("");
        setCityId("");
        setCityName("");
      }
    }
  }, [districtsData, districtId, isDistrictsLoading, isDistrictsFetching]);

  // Match city name to city ID if set by text from Party or Lead
  useEffect(() => {
    if (cityName && !cityId && citiesData.length > 0) {
      const ciMatch = citiesData.find(
        (ci) => ci.name.trim().toLowerCase() === cityName.trim().toLowerCase()
      );
      if (ciMatch) {
        setCityId(ciMatch._id || ciMatch.id || "");
      }
    }
  }, [citiesData, cityName, cityId]);

  // If cityId is set but does not belong to the currently loaded cities for this district/state, clear it
  useEffect(() => {
    if (cityId && citiesData.length > 0 && !isCitiesLoading) {
      const exists = citiesData.some((ci) => ci._id === cityId || ci.id === cityId);
      if (!exists) {
        setCityId("");
        setCityName("");
      }
    }
  }, [citiesData, cityId, isCitiesLoading]);

  const { data: leadsData = [], isLoading: isLeadsLoading } = useGetLeadsQuery(
    {
      search: leadSearch.trim() || undefined,
      assigned_to: assignedExecutiveId || undefined,
      limit: 50,
      paginate: "true",
    },
    { skip: !open || !isExistingLead }
  );

  const { data: facilitiesData = [], isLoading: isFacilitiesLoading } = useGetPowerFacilitiesQuery(
    { search: facilitySearch.trim() || undefined, limit: 30 },
    { skip: !open || !isFacility }
  );

  const { data: enquiriesData = [], isLoading: isEnquiriesLoading } = useGetPowerEnquiriesQuery(
    { search: enquirySearch.trim() || undefined, limit: 30 },
    { skip: !open || !isEnquiry }
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setPartyDropdownOpen(false);
        setLeadDropdownOpen(false);
        setFacilityDropdownOpen(false);
        setEnquiryDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Only re-initialize when modal transitions from closed to open or when initial record changes
  const prevOpenRef = useRef(false);
  useEffect(() => {
    if (open && (!prevOpenRef.current || initial)) {
      setInternalPlanDate(ymdFromPlanDate(planDate) || new Date().toISOString().slice(0, 10));
      const targetSalesUser =
        (typeof initial?.sales_user === "object"
          ? (initial.sales_user as any)?._id || (initial.sales_user as any)?.id
          : typeof initial?.sales_user === "string"
          ? initial.sales_user
          : "") ||
        salesUserId ||
        sessionUserId ||
        "";
      setInternalSalesUserId(targetSalesUser);

      if (initial) {
        setPartyType(
          initial.party_type === "new_party" ? "existing" : (initial.party_type || (isPowerAudit ? "facility" : "existing"))
        );
        const pId =
          typeof initial.party === "object" && initial.party
            ? initial.party._id || (initial.party as { id?: string }).id
            : typeof initial.party === "string"
              ? initial.party
              : "";
        setSelectedPartyId(pId || "");
        setSelectedLeadId("");
        setPartyName(partyNameOf(initial));

        const rawContacts = Array.isArray(initial.contacts) && initial.contacts.length > 0
          ? initial.contacts
          : (initial.contact_person || initial.contact_number || initial.phone || initial.contact_email)
            ? [
                {
                  contact_person: initial.contact_person || "",
                  contact_number: initial.contact_number || initial.phone || "",
                  contact_email: initial.contact_email || "",
                },
              ]
            : [];

        if (rawContacts.length > 0) {
          setContacts(
            rawContacts.map((c: any, i) => ({
              id: `c-init-${i}-${Date.now()}`,
              contact_person: c.contact_person || c.name || "",
              contact_number: c.contact_number || c.phone || c.alternate_phone || "",
              contact_email: c.contact_email || c.email || "",
              designation: c.designation || c.department || "",
            }))
          );
        } else {
          setContacts([{ id: "c-1", contact_person: "", contact_number: "", contact_email: "" }]);
        }

        setAddress(initial.address || "");
        setCountryId(initial.country_id || "");
        setCountryName(initial.country || "");
        setStateId(initial.state_id || "");
        setStateName(initial.state || "");
        setDistrictId(initial.district_id || "");
        setDistrictName(initial.district || "");
        setCityId(initial.city_id || "");
        setCityName(initial.city || "");
        setGstNo((initial as any)?.gst_no || (initial as any)?.gst || "");
        setPurpose(initial.purpose || "");
        setNotes(initial.notes || "");
        setManagerRemarks(initial.manager_remarks || "");
        setPlannedStartTime(timeFromIso(initial.planned_start_time));
        setPlannedEndTime(timeFromIso(initial.planned_end_time));
      } else {
        setPartyType(isPowerAudit ? "facility" : "existing");
        setSelectedPartyId("");
        setSelectedLeadId("");
        setPartyName("");
        setGstNo("");
        setContacts([{ id: "c-1", contact_person: "", contact_number: "", contact_email: "" }]);
        setAddress("");
        setCountryId(defaultCountryId || "");
        setCountryName(defaultCountryName || "India");
        setStateId(defaultStateId || "");
        setStateName(defaultStateName || "Punjab");
        setDistrictId(defaultDistrictId || defaultDistrictIds[0] || "");
        setDistrictName(defaultDistrictName || defaultDistrictNames[0] || "");
        setCityId(defaultCityId || "");
        setCityName(defaultCityName || "");
        setPurpose("");
        setNotes("");
        setManagerRemarks("");
        setPlannedStartTime("");
        setPlannedEndTime("");
      }
      setPartySearch("");
      setLeadSearch("");
      setFacilitySearch("");
      setEnquirySearch("");
      setPartyDropdownOpen(false);
      setLeadDropdownOpen(false);
      setFacilityDropdownOpen(false);
      setEnquiryDropdownOpen(false);
      setErrors({});
    }
    prevOpenRef.current = open;
  }, [
    open,
    initial,
    planDate,
    salesUserId,
    sessionUserId,
    isPowerAudit,
    defaultCountryId,
    defaultCountryName,
    defaultStateId,
    defaultStateName,
    defaultDistrictIds,
    defaultDistrictNames,
    defaultDistrictId,
    defaultDistrictName,
    defaultCityIds,
    defaultCityNames,
    defaultCityId,
    defaultCityName,
  ]);

  if (!open) return null;

  function handleSelectParty(party: PartyRecord) {
    const pId = party._id || party.id || "";
    setSelectedPartyId(pId);
    setSelectedLeadId("");
    setPartyName(party.party_name || "");
    setGstNo(party.gst_no || "");
    setAddress(formatPartyAddress(party));

    // Geography sync from selected Party
    if (party.country_id) {
      setCountryId(party.country_id);
      const cMatch = countriesData.find((c) => c._id === party.country_id || c.id === party.country_id);
      setCountryName(cMatch?.name || "India");
    } else {
      const cName = (party.billing_address as any)?.country || "India";
      setCountryName(cName);
      const cMatch = countriesData.find((c) => c.name.toLowerCase() === cName.toLowerCase());
      if (cMatch) setCountryId(cMatch._id || cMatch.id || "");
    }

    if (party.state_id) {
      setStateId(party.state_id);
      setStateName(party.state || (party.billing_address as any)?.state || "");
    } else if (party.state || (party.billing_address as any)?.state) {
      const sName = party.state || (party.billing_address as any)?.state || "";
      setStateName(sName);
      setStateId("");
    } else {
      setStateId("");
      setStateName("");
    }

    if (party.district_id || (party.billing_address as any)?.district_id) {
      setDistrictId(party.district_id || (party.billing_address as any)?.district_id || "");
      setDistrictName(party.district || (party.billing_address as any)?.district || "");
    } else if (party.district || (party.billing_address as any)?.district) {
      setDistrictName(party.district || (party.billing_address as any)?.district || "");
      setDistrictId("");
    } else {
      setDistrictId("");
      setDistrictName("");
    }

    if (party.city_id) {
      setCityId(party.city_id);
      setCityName(party.city || (party.billing_address as any)?.city || "");
    } else if (party.city || (party.billing_address as any)?.city) {
      const ctName = party.city || (party.billing_address as any)?.city || "";
      setCityName(ctName);
      setCityId("");
    } else {
      setCityId("");
      setCityName("");
    }

    const list: ContactFormItem[] = [];
    if (Array.isArray(party.contacts) && party.contacts.length > 0) {
      party.contacts.forEach((c, idx) => {
        const name = (c.contact_person || c.name || "").trim();
        const phone = (c.contact_number || c.phone || c.alternate_phone || "").trim();
        const email = (c.contact_email || c.email || "").trim();
        const desig = (c.designation || c.department || "").trim();
        if (name || phone || email) {
          list.push({
            id: `party-c-${idx}-${Date.now()}`,
            contact_person: name,
            contact_number: phone,
            contact_email: email,
            designation: desig,
          });
        }
      });
    }

    if (list.length === 0 && (party.contact_person || party.mobile || party.email)) {
      list.push({
        id: `party-root-${Date.now()}`,
        contact_person: party.contact_person || "",
        contact_number: party.mobile || "",
        contact_email: party.email || "",
      });
    }

    if (list.length === 0) {
      list.push({ id: "c-1", contact_person: "", contact_number: "", contact_email: "" });
    }

    setContacts(list);
    setPartyDropdownOpen(false);
    setPartySearch("");
    setErrors({});
  }

  function handleSelectFacility(facility: PowerFacility) {
    const fId = facility.id || facility._id || "";
    setSelectedPartyId(fId);
    setSelectedLeadId("");
    setPartyName(facility.name || "");

    const parts = [facility.address, facility.city].filter(Boolean);
    if (parts.length > 0) {
      setAddress(parts.join(", "));
    }

    if (facility.audit_type) {
      setPurpose(facility.audit_type);
    }

    const reps = Array.isArray(facility.client_representatives) && facility.client_representatives.length > 0
      ? facility.client_representatives
      : [];

    const list: ContactFormItem[] = [];
    reps.forEach((rep, idx) => {
      if (rep.name || rep.contact_number || rep.email) {
        list.push({
          id: `c-fac-${idx}-${Date.now()}`,
          contact_person: rep.name || "",
          contact_number: rep.contact_number || "",
          contact_email: rep.email || "",
          designation: rep.designation || "",
        });
      }
    });

    if (list.length === 0 && (facility.client_representative || facility.client_contact_number || facility.client_email)) {
      list.push({
        id: `c-fac-main-${Date.now()}`,
        contact_person: facility.client_representative || "",
        contact_number: facility.client_contact_number || "",
        contact_email: facility.client_email || "",
      });
    }

    if (list.length > 0) {
      setContacts(list);
    } else {
      setContacts([{ id: "c-1", contact_person: "", contact_number: "", contact_email: "" }]);
    }

    if (facility.audit_number) {
      setNotes((prev) => (prev ? prev : `Audit Number: ${facility.audit_number}`));
    }

    setFacilityDropdownOpen(false);
    setFacilitySearch("");
    setErrors({});
  }

  function handleSelectEnquiry(enquiry: PowerEnquiry) {
    const eId = enquiry.id || enquiry._id || "";
    setSelectedPartyId(eId);
    setSelectedLeadId(eId);
    setPartyName(enquiry.name || "");

    const parts = [enquiry.address, enquiry.city].filter(Boolean);
    if (parts.length > 0) {
      setAddress(parts.join(", "));
    }

    if (Array.isArray(enquiry.requested_audit_types) && enquiry.requested_audit_types.length > 0) {
      setPurpose(enquiry.requested_audit_types.join(", "));
    } else if (enquiry.source) {
      setPurpose(`Enquiry Follow-up (${enquiry.source})`);
    }

    const reps = Array.isArray(enquiry.client_representatives) && enquiry.client_representatives.length > 0
      ? enquiry.client_representatives
      : [];

    const list: ContactFormItem[] = [];
    reps.forEach((rep, idx) => {
      if (rep.name || rep.contact_number || rep.email) {
        list.push({
          id: `c-enq-${idx}-${Date.now()}`,
          contact_person: rep.name || "",
          contact_number: rep.contact_number || "",
          contact_email: rep.email || "",
          designation: rep.designation || "",
        });
      }
    });

    if (list.length === 0 && (enquiry.client_representative || enquiry.client_contact_number || enquiry.client_email)) {
      list.push({
        id: `c-enq-main-${Date.now()}`,
        contact_person: enquiry.client_representative || "",
        contact_number: enquiry.client_contact_number || "",
        contact_email: enquiry.client_email || "",
      });
    }

    if (list.length > 0) {
      setContacts(list);
    } else {
      setContacts([{ id: "c-1", contact_person: "", contact_number: "", contact_email: "" }]);
    }

    if (enquiry.enquiry_number) {
      setNotes((prev) => (prev ? prev : `Enquiry Number: ${enquiry.enquiry_number}`));
    }

    setEnquiryDropdownOpen(false);
    setEnquirySearch("");
    setErrors({});
  }

  function handleSelectLead(lead: LeadRecord) {
    const leadId = lead._id || lead.id || "";
    setSelectedLeadId(leadId);
    setSelectedPartyId("");
    setPartyName(leadDisplayName(lead));
    setGstNo((lead as any).gst_no || (lead as any).gstin || "");
    setAddress(formatLeadAddress(lead));

    const lCountry = lead.billing_address?.country || lead.country;
    const lCountryId = lead.billing_address?.country_id;
    const lState = lead.billing_address?.state || lead.state;
    const lStateId = lead.billing_address?.state_id;
    const lDistrict = lead.billing_address?.district || lead.district;
    const lDistrictId = lead.billing_address?.district_id;
    const lCity = lead.billing_address?.city || lead.city;
    const lCityId = lead.billing_address?.city_id;
    if (lCountryId) setCountryId(lCountryId);
    if (lCountry) setCountryName(lCountry);
    if (lStateId) setStateId(lStateId);
    else if (lState) setStateId("");
    if (lState) setStateName(lState);
    if (lDistrictId) setDistrictId(lDistrictId);
    else if (lDistrict) setDistrictId("");
    if (lDistrict) setDistrictName(lDistrict);
    if (lCityId) setCityId(lCityId);
    else if (lCity) setCityId("");
    if (lCity) setCityName(lCity);

    const list: ContactFormItem[] = [];
    if (Array.isArray(lead.contacts) && lead.contacts.length > 0) {
      lead.contacts.forEach((c, idx) => {
        if (c.name || c.phone || c.alternate_phone || c.email) {
          list.push({
            id: `lead-c-${idx}-${Date.now()}`,
            contact_person: c.name || "",
            contact_number: c.phone || c.alternate_phone || "",
            contact_email: c.email || "",
            designation: c.designation || c.department || "",
          });
        }
      });
    }

    if (list.length === 0 && (lead.name || lead.phone || lead.alternate_phone || lead.email)) {
      list.push({
        id: `lead-root-${Date.now()}`,
        contact_person: lead.name || "",
        contact_number: lead.phone || lead.alternate_phone || "",
        contact_email: lead.email || "",
      });
    }

    if (list.length === 0) {
      list.push({ id: "c-1", contact_person: "", contact_number: "", contact_email: "" });
    }

    setContacts(list);
    setLeadDropdownOpen(false);
    setLeadSearch("");
    setErrors({});
  }

  function handlePartyTypeChange(nextType: WorkPlanVisitPartyType) {
    setPartyType(nextType);
    if (nextType === "existing" || nextType === "facility") {
      setSelectedLeadId("");
    }
    if (nextType === "existing_lead") {
      setSelectedPartyId("");
    }
    setPartyDropdownOpen(false);
    setLeadDropdownOpen(false);
    setFacilityDropdownOpen(false);
    setEnquiryDropdownOpen(false);
  }

  const handleAddContact = () => {
    setContacts((prev) => [
      ...prev,
      {
        id: `c-new-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        contact_person: "",
        contact_number: "",
        contact_email: "",
      },
    ]);
  };

  const handleRemoveContact = (index: number) => {
    if (contacts.length <= 1) return;
    setContacts((prev) => prev.filter((_, i) => i !== index));
    setErrors((prev) => {
      const next = { ...prev };
      delete next[`contactPerson_${index}`];
      delete next[`contactNumber_${index}`];
      delete next[`contactEmail_${index}`];
      return next;
    });
  };

  const handleContactChange = (index: number, field: keyof ContactFormItem, value: string) => {
    setContacts((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    const errKey =
      field === "contact_person"
        ? `contactPerson_${index}`
        : field === "contact_number"
        ? `contactNumber_${index}`
        : `contactEmail_${index}`;
    if (errors[errKey]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[errKey];
        return next;
      });
    }
  };

  async function handleSave() {
    if (planCompleted) return;
    const errs: Record<string, string> = {};
    if (!internalPlanDate) {
      errs.planDate = "Plan date is required";
    }
    if (!partyName.trim()) {
      errs.partyName = isFacility
        ? "Facility name is required"
        : isEnquiry
        ? "Enquiry name is required"
        : isExistingLead
        ? "Lead / company name is required"
        : "Party / Company name is required";
    }
    if (isExistingParty && !selectedPartyId) {
      errs.partyName = "Select an existing party from the list or click '+ Quick Add Party'";
    }
    if (isFacility && !selectedPartyId) {
      errs.partyName = "Select a facility from the search list";
    }
    if (isEnquiry && !selectedPartyId) {
      errs.partyName = "Select an enquiry from the search list";
    }

    if (contacts.length === 0) {
      errs.contacts = "At least one contact person is required";
    }

    contacts.forEach((c, idx) => {
      if (!c.contact_person.trim()) {
        errs[`contactPerson_${idx}`] = "Contact person name is required";
      }
      if (!c.contact_number.trim()) {
        errs[`contactNumber_${idx}`] = "Contact phone / mobile is required";
      }
      if (c.contact_email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.contact_email.trim())) {
        errs[`contactEmail_${idx}`] = "Enter a valid email address";
      }
    });

    if (!countryId && !countryName.trim()) {
      errs.country = "Country is required";
    }
    if (!stateId && !stateName.trim()) {
      errs.state = "State is required";
    }
    if (hasDistrictsForState && !districtId && !districtName.trim()) {
      errs.district = "District is required";
    }
    if (!cityId && !cityName.trim()) {
      errs.city = "City / Town is required";
    }

    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    const primary = contacts[0] || { contact_person: "", contact_number: "", contact_email: "" };
    const primarySanitizedEmail =
      primary.contact_email?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(primary.contact_email.trim())
        ? primary.contact_email.trim()
        : `${(primary.contact_person.trim().toLowerCase().replace(/[^a-z0-9]/g, "") || "contact")}@client.com`;

    const cleanContacts = contacts.map((c) => ({
      contact_person: c.contact_person.trim(),
      contact_number: c.contact_number.trim(),
      contact_email:
        c.contact_email?.trim() && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.contact_email.trim())
          ? c.contact_email.trim()
          : undefined,
      ...(c.designation?.trim() ? { designation: c.designation.trim() } : {}),
    }));

    // Backend of work-planner checks and creates/updates Party Master with party_type 'visits'
    onSubmit({
      planDate: internalPlanDate,
      salesUserId: internalSalesUserId || sessionUserId,
      party_type: partyType,
      ...((isExistingParty || isFacility || isEnquiry) && selectedPartyId ? { party: selectedPartyId } : {}),
      party_name: partyName.trim(),
      contact_person: primary.contact_person.trim(),
      contact_number: primary.contact_number.trim(),
      contact_email: primarySanitizedEmail,
      contacts: cleanContacts,
      address: address.trim() || undefined,
      country_id: countryId || undefined,
      state_id: stateId || undefined,
      district_id: districtId || undefined,
      city_id: cityId || undefined,
      country: countryName || undefined,
      state: stateName || undefined,
      district: districtName || undefined,
      city: cityName || undefined,
      gst_no: gstNo.trim() || undefined,
      purpose: purpose.trim() || undefined,
      notes: notes.trim() || undefined,
      manager_remarks: managerRemarks.trim() || undefined,
      planned_start_time: combinePlanDateAndTime(internalPlanDate, plannedStartTime),
      planned_end_time: combinePlanDateAndTime(internalPlanDate, plannedEndTime),
    });
  }

  const searchLabel = isFacility
    ? "Search Audit Facility"
    : isEnquiry
    ? "Search Audit Enquiry"
    : isExistingLead
    ? "Search Existing Lead"
    : "Search Existing Party / Lead";

  const searchPlaceholder = isFacility
    ? "Search by facility name, audit no, city, contact..."
    : isEnquiry
    ? "Search by enquiry name, enquiry no, city, contact..."
    : isExistingLead
    ? "Search by company, contact, phone, lead no..."
    : "Search by party name, mobile, email...";

  const dropdownOpen = isFacility
    ? facilityDropdownOpen
    : isEnquiry
    ? enquiryDropdownOpen
    : isExistingLead
    ? leadDropdownOpen
    : partyDropdownOpen;

  const searchValue = isFacility
    ? facilityDropdownOpen
      ? facilitySearch
      : partyName
    : isEnquiry
    ? enquiryDropdownOpen
      ? enquirySearch
      : partyName
    : isExistingLead
    ? leadDropdownOpen
      ? leadSearch
      : partyName
    : partyDropdownOpen
      ? partySearch
      : partyName;

  const isSearchLoading = isFacility
    ? isFacilitiesLoading
    : isEnquiry
    ? isEnquiriesLoading
    : isExistingLead
    ? isLeadsLoading
    : isPartiesLoading;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-200"
      role="presentation"
      onClick={() => !isSaving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full sm:max-w-xl max-h-[94vh] sm:max-h-[90vh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border border-border bg-card shadow-2xl animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Indicator Handle */}
        <div className="flex justify-center pt-2.5 pb-1 sm:hidden">
          <div className="h-1.5 w-12 rounded-full bg-border" />
        </div>

        <div className="flex items-center justify-between border-b border-border px-4 sm:px-5 py-3 sm:py-4 bg-surface-muted/30 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-foreground">
              {mode === "create" ? "Add Field Visit" : "Edit Field Visit"}
            </h2>
            <p className="text-[11px] sm:text-xs text-muted">
              {adminRole
                ? "Portal Admin — Assign visit for any portal member"
                : managerRole
                ? "Portal Manager — Assign visit for yourself or reporting team"
                : isPowerAudit
                ? "Power Audit — Schedule site audit facility & enquiry visits"
                : "Schedule your field visit details"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1 text-muted hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 px-4 sm:px-5 py-3.5 sm:py-4">
          {/* Date & Executive Assignment Bar within Scope */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-surface-muted/60 rounded-xl border border-border">
            <div>
              <label className={labelClass}>
                <Calendar className="inline h-3.5 w-3.5 mr-1 text-primary" />
                Plan Date <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={internalPlanDate}
                onChange={(e) => setInternalPlanDate(e.target.value)}
                disabled={isSaving}
                className={inputClass}
              />
              {errors.planDate && (
                <p className="mt-1 text-xs text-rose-500">{errors.planDate}</p>
              )}
            </div>

            <div>
              <label className={labelClass}>
                <User className="inline h-3.5 w-3.5 mr-1 text-primary" />
                Assign Executive / Team Member <span className="text-rose-500">*</span>
              </label>
              {elevatedRole ? (
                <select
                  value={internalSalesUserId}
                  onChange={(e) => setInternalSalesUserId(e.target.value)}
                  disabled={isSaving}
                  className={inputClass}
                >
                  {allowedExecutives.map((exec) => (
                    <option key={exec._id || exec.id} value={exec._id || exec.id}>
                      {exec.name} {exec._id === sessionUserId ? "(Self)" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs font-semibold text-foreground">
                  {sessionUser?.name || "Self"} (Executive)
                </div>
              )}
            </div>
          </div>

          {/* Work Plan Detection Banner */}
          {internalPlanDate && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs transition ${
                planCompleted
                  ? "border-rose-500/40 bg-rose-50/80 dark:bg-rose-950/20 text-rose-800 dark:text-rose-300"
                  : existingPlan
                  ? "border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300"
                  : "border-border bg-surface-muted/40 text-muted"
              }`}
            >
              {isCheckingPlan ? (
                <div className="flex items-center gap-2">
                  <div className="h-3 w-3 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <span>Checking for work plan…</span>
                </div>
              ) : planCompleted ? (
                <>
                  <Info className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <div>
                    <span className="font-semibold text-rose-900 dark:text-rose-200">
                      Work plan completed:
                    </span>{" "}
                    The work plan for {formatPlanDate(internalPlanDate)} is completed. New visits cannot be added to this day.
                  </div>
                </>
              ) : existingPlan ? (
                <>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <span className="font-semibold text-emerald-900 dark:text-emerald-200">
                      Work Plan Found ({existingPlan.status || "planned"}):
                    </span>{" "}
                    This visit will be automatically added to the work plan for{" "}
                    {formatPlanDate(internalPlanDate)}.
                  </div>
                </>
              ) : (
                <>
                  <Info className="h-4 w-4 shrink-0 text-muted" />
                  <div>
                    <span className="font-medium text-foreground">No work plan for this date:</span>{" "}
                    This visit will be created as a standalone visit.
                  </div>
                </>
              )}
            </div>
          )}

          <div>
            <label className={labelClass}>
              Party Category / Type <span className="text-rose-500">*</span>
            </label>
            <div className={`grid gap-2 ${partyTypeOptions.length > 4 ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-4"}`}>
              {partyTypeOptions.map((opt) => {
                const isSelected = partyType === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-xs font-semibold transition ${
                      isSelected
                        ? "border-primary bg-primary-muted text-primary shadow-xs"
                        : "border-border bg-surface-muted/50 text-muted hover:border-border hover:text-foreground"
                    } ${isSaving ? "opacity-60 cursor-not-allowed" : ""}`}
                  >
                    <input
                      type="radio"
                      name="partyType"
                      value={opt.value}
                      checked={isSelected}
                      disabled={isSaving}
                      onChange={() => handlePartyTypeChange(opt.value)}
                      className="sr-only"
                    />
                    <div
                      className={`h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                        isSelected ? "border-primary" : "border-border"
                      }`}
                    >
                      {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-primary" />}
                    </div>
                    <span className="truncate">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {isExistingType ? (
            <div className="relative space-y-1.5" ref={dropdownRef}>
              <div className="flex items-center justify-between">
                <label className={labelClass}>
                  {searchLabel} <span className="text-rose-500">*</span>
                </label>
                {isExistingParty && (
                  <button
                    type="button"
                    onClick={() => openQuickPartyModal(partySearch || (selectedPartyId ? "" : partyName) || "")}
                    disabled={isSaving}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:text-primary-hover transition cursor-pointer"
                    title="Quick add a new party to Party Master"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>+ Quick Add Party</span>
                  </button>
                )}
              </div>

              {isExistingLead && !assignedExecutiveId ? (
                <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs text-blue-800">
                  Showing all accessible leads. Select an executive above to filter by specific assignee.
                </p>
              ) : null}

              <div className="relative">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  type="text"
                  placeholder={searchPlaceholder}
                  value={searchValue}
                  onFocus={() => {
                    if (isFacility) setFacilityDropdownOpen(true);
                    else if (isEnquiry) setEnquiryDropdownOpen(true);
                    else if (isExistingLead) setLeadDropdownOpen(true);
                    else setPartyDropdownOpen(true);
                  }}
                  onChange={(e) => {
                    const value = e.target.value;
                    setPartyName(value);
                    if (isFacility) {
                      setFacilitySearch(value);
                      if (!facilityDropdownOpen) setFacilityDropdownOpen(true);
                    } else if (isEnquiry) {
                      setEnquirySearch(value);
                      if (!enquiryDropdownOpen) setEnquiryDropdownOpen(true);
                    } else if (isExistingLead) {
                      setLeadSearch(value);
                      if (!leadDropdownOpen) setLeadDropdownOpen(true);
                    } else {
                      setPartySearch(value);
                      if (!partyDropdownOpen) setPartyDropdownOpen(true);
                    }
                  }}
                  disabled={isSaving}
                  className={`${inputClass} pl-9 pr-8`}
                />
                {partyName ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPartyName("");
                      setSelectedPartyId("");
                      setSelectedLeadId("");
                      setPartySearch("");
                      setLeadSearch("");
                      setFacilitySearch("");
                      setEnquirySearch("");
                    }}
                    className="absolute right-2.5 top-2.5 text-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>

              {errors.partyName && (
                <p className="text-xs text-rose-500">{errors.partyName}</p>
              )}

              {dropdownOpen && (
                <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-border bg-card shadow-lg">
                  {isSearchLoading ? (
                    <div className="p-3 text-center text-xs text-muted">Searching…</div>
                  ) : isFacility ? (
                    facilitiesData.length === 0 ? (
                      <div className="p-3 text-center text-xs text-muted">
                        No audit facilities found.
                      </div>
                    ) : (
                      facilitiesData.map((facility: PowerFacility) => {
                        const fId = facility.id || facility._id || "";
                        const isSelected = selectedPartyId === fId;
                        return (
                          <div
                            key={fId}
                            onClick={() => handleSelectFacility(facility)}
                            className={`flex cursor-pointer items-start justify-between border-b border-border/50 p-2.5 text-xs hover:bg-surface-muted transition ${
                              isSelected ? "bg-primary/10" : ""
                            }`}
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground truncate">
                                  {facility.name}
                                </span>
                                {facility.audit_number ? (
                                  <span className="shrink-0 rounded-md bg-blue-500/10 px-1.5 py-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                    {facility.audit_number}
                                  </span>
                                ) : null}
                                {facility.status ? (
                                  <span
                                    className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                                      facility.status === "active"
                                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                        : "bg-zinc-500/10 text-zinc-500"
                                    }`}
                                  >
                                    {facility.status.toUpperCase()}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-muted text-[11px] flex flex-wrap items-center gap-x-2">
                                {facility.client_representative ? (
                                  <span>{facility.client_representative}</span>
                                ) : null}
                                {facility.client_contact_number ? (
                                  <span>• {facility.client_contact_number}</span>
                                ) : null}
                                {facility.audit_type ? (
                                  <span className="text-primary font-medium">
                                    • {facility.audit_type}
                                  </span>
                                ) : null}
                              </div>
                              {facility.address || facility.city ? (
                                <div className="text-muted/80 text-[11px] truncate">
                                  {[facility.address, facility.city]
                                    .filter(Boolean)
                                    .join(", ")}
                                </div>
                              ) : null}
                            </div>
                            {isSelected && (
                              <Check className="h-4 w-4 text-primary shrink-0 ml-2 mt-0.5" />
                            )}
                          </div>
                        );
                      })
                    )
                  ) : isEnquiry ? (
                    enquiriesData.length === 0 ? (
                      <div className="p-3 text-center text-xs text-muted">
                        No audit enquiries found.
                      </div>
                    ) : (
                      enquiriesData.map((enquiry: PowerEnquiry) => {
                        const eId = enquiry.id || enquiry._id || "";
                        const isSelected = selectedPartyId === eId || selectedLeadId === eId;
                        return (
                          <div
                            key={eId}
                            onClick={() => handleSelectEnquiry(enquiry)}
                            className={`flex cursor-pointer items-start justify-between border-b border-border/50 p-2.5 text-xs hover:bg-surface-muted transition ${
                              isSelected ? "bg-primary/10" : ""
                            }`}
                          >
                            <div className="space-y-1 min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-foreground truncate">
                                  {enquiry.name}
                                </span>
                                {enquiry.enquiry_number ? (
                                  <span className="shrink-0 rounded-md bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                    {enquiry.enquiry_number}
                                  </span>
                                ) : null}
                                {enquiry.enquiry_status ? (
                                  <span className="shrink-0 rounded-md bg-purple-500/10 px-1.5 py-0.5 text-[10px] font-bold text-purple-600 dark:text-purple-400 uppercase">
                                    {enquiry.enquiry_status}
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-muted text-[11px] flex flex-wrap items-center gap-x-2">
                                {enquiry.client_representative ? (
                                  <span>{enquiry.client_representative}</span>
                                ) : null}
                                {enquiry.client_contact_number ? (
                                  <span>• {enquiry.client_contact_number}</span>
                                ) : null}
                                {Array.isArray(enquiry.requested_audit_types) &&
                                enquiry.requested_audit_types.length > 0 ? (
                                  <span className="text-primary font-medium">
                                    • {enquiry.requested_audit_types.join(", ")}
                                  </span>
                                ) : null}
                              </div>
                              {enquiry.address || enquiry.city ? (
                                <div className="text-muted/80 text-[11px] truncate">
                                  {[enquiry.address, enquiry.city]
                                    .filter(Boolean)
                                    .join(", ")}
                                </div>
                              ) : null}
                            </div>
                            {isSelected && (
                              <Check className="h-4 w-4 text-primary shrink-0 ml-2 mt-0.5" />
                            )}
                          </div>
                        );
                      })
                    )
                  ) : isExistingLead ? (
                    leadsData.length === 0 ? (
                      <div className="p-3 text-center text-xs text-muted">
                        No leads found.
                      </div>
                    ) : (
                      leadsData.map((lead: LeadRecord) => {
                        const lId = lead._id || lead.id || "";
                        const primary = primaryLeadContact(lead);
                        const isSelected = selectedLeadId === lId;
                        return (
                          <div
                            key={lId}
                            onClick={() => handleSelectLead(lead)}
                            className={`flex cursor-pointer items-start justify-between border-b border-border/50 p-2.5 text-xs hover:bg-surface-muted transition ${
                              isSelected ? "bg-primary/10" : ""
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="font-semibold text-foreground truncate">
                                {leadDisplayName(lead)}
                              </div>
                              {primary?.name ? (
                                <div className="text-muted text-[11px] truncate">
                                  {primary.name}
                                  {primary.phone ? ` • ${primary.phone}` : ""}
                                </div>
                              ) : null}
                              {formatLeadAddress(lead) ? (
                                <div className="text-muted/80 text-[11px] truncate">
                                  {formatLeadAddress(lead)}
                                </div>
                              ) : null}
                            </div>
                            {isSelected && (
                              <Check className="h-4 w-4 text-primary shrink-0 ml-2 mt-0.5" />
                            )}
                          </div>
                        );
                      })
                    )
                  ) : partiesData.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted space-y-2.5">
                      <div className="font-medium text-foreground">
                        No parties found
                        {partySearch.trim() ? ` matching "${partySearch.trim()}"` : ""}.
                      </div>
                      <div className="pt-1 flex flex-col items-center gap-1.5">
                        <p className="text-[11px] text-muted">
                          Can&apos;t find this party in Party Master?
                        </p>
                        <button
                          type="button"
                          onClick={() => openQuickPartyModal(partySearch || (selectedPartyId ? "" : partyName) || "")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover active:scale-95 transition cursor-pointer shadow-xs"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Quick Add {partySearch ? `"${partySearch}"` : "Party"} to Master</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div>
                      {partiesData.map((party: PartyRecord) => {
                        const pId = party._id || party.id || "";
                        const isSelected = selectedPartyId === pId;
                        const partyLocationBadge = dedupeGeoParts([
                          party.city ||
                            (party.billing_address as any)?.city ||
                            (party.shipping_address as any)?.city,
                          party.district || (party.billing_address as any)?.district,
                        ]).join(", ");
                        return (
                          <div
                            key={pId}
                            onClick={() => handleSelectParty(party)}
                            className={`flex cursor-pointer items-start justify-between border-b border-border/50 p-2.5 text-xs hover:bg-surface-muted transition ${
                              isSelected ? "bg-primary/10" : ""
                            }`}
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-semibold text-foreground truncate">
                                  {party.party_name}
                                </span>
                                {partyLocationBadge && (
                                  <span className="inline-flex items-center rounded bg-primary/10 px-1.5 py-0.2 text-[10px] font-medium text-primary">
                                    {partyLocationBadge}
                                  </span>
                                )}
                              </div>
                              {party.contact_person ? (
                                <div className="text-muted text-[11px] truncate">
                                  {party.contact_person}
                                  {party.mobile ? ` • ${party.mobile}` : ""}
                                </div>
                              ) : null}
                              {formatPartyAddress(party) ? (
                                <div className="text-muted/80 text-[11px] truncate">
                                  {formatPartyAddress(party)}
                                </div>
                              ) : null}
                            </div>
                            {isSelected && (
                              <Check className="h-4 w-4 text-primary shrink-0 ml-2 mt-0.5" />
                            )}
                          </div>
                        );
                      })}
                      <div className="sticky bottom-0 border-t border-border bg-surface-muted/95 backdrop-blur-xs px-3 py-2 flex items-center justify-between">
                        <span className="text-[11px] text-muted">Can&apos;t find the party?</span>
                        <button
                          type="button"
                          onClick={() => openQuickPartyModal(partySearch || "")}
                          className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:underline cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>+ Quick Add Party</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}

          {/* Contacts Section */}
          <div className="space-y-3 rounded-xl border border-border bg-surface-muted/40 p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold text-foreground">
                  Contacts / People Met ({contacts.length})
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddContact}
                disabled={isSaving}
                className="inline-flex items-center gap-1 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary hover:bg-primary/20 transition cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Contact</span>
              </button>
            </div>

            {errors.contacts && (
              <p className="text-xs text-rose-500 font-medium">{errors.contacts}</p>
            )}

            <div className="space-y-3">
              {contacts.map((contact, idx) => (
                <div
                  key={contact.id}
                  className="rounded-lg border border-border bg-card p-3 space-y-2.5 relative shadow-2xs"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          idx === 0
                            ? "bg-primary/15 text-primary"
                            : "bg-surface-muted text-muted"
                        }`}
                      >
                        {idx === 0 ? "Primary Contact" : `Contact #${idx + 1}`}
                      </span>
                      {contact.designation && (
                        <span className="text-[10px] text-muted italic">
                          ({contact.designation})
                        </span>
                      )}
                    </div>
                    {contacts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveContact(idx)}
                        disabled={isSaving}
                        className="rounded p-1 text-muted hover:bg-rose-500/10 hover:text-rose-600 transition cursor-pointer"
                        title="Remove contact"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Contact Person Name <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                        <input
                          type="text"
                          value={contact.contact_person}
                          onChange={(e) =>
                            handleContactChange(idx, "contact_person", e.target.value)
                          }
                          placeholder="Dr. Rajesh Gupta / Mr. Sharma"
                          disabled={isSaving}
                          className={`${inputClass} pl-8 text-xs`}
                        />
                      </div>
                      {errors[`contactPerson_${idx}`] && (
                        <p className="mt-1 text-[11px] text-rose-500">
                          {errors[`contactPerson_${idx}`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-muted">
                        Contact Phone / Mobile <span className="text-rose-500">*</span>
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                        <input
                          type="tel"
                          value={contact.contact_number}
                          onChange={(e) =>
                            handleContactChange(idx, "contact_number", e.target.value)
                          }
                          placeholder="9876543210"
                          disabled={isSaving}
                          className={`${inputClass} pl-8 text-xs`}
                        />
                      </div>
                      {errors[`contactNumber_${idx}`] && (
                        <p className="mt-1 text-[11px] text-rose-500">
                          {errors[`contactNumber_${idx}`]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-muted">
                      Contact Email (Optional)
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                      <input
                        type="email"
                        value={contact.contact_email}
                        onChange={(e) =>
                          handleContactChange(idx, "contact_email", e.target.value)
                        }
                        placeholder="contact@client.com"
                        disabled={isSaving}
                        className={`${inputClass} pl-8 text-xs`}
                      />
                    </div>
                    {errors[`contactEmail_${idx}`] && (
                      <p className="mt-1 text-[11px] text-rose-500">
                        {errors[`contactEmail_${idx}`]}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Geography & Location Section */}
          <div className="space-y-3 rounded-xl border border-border bg-surface-muted/30 p-3.5">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary" />
              <span className="text-xs font-bold text-foreground">
                Location & Geography (Party Master)
              </span>
            </div>

            {/* Country / State / District / City-Town 2x2 cascading selector */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <SearchableSelect
                label="Country"
                required
                options={countryOptions}
                valueId={countryId}
                valueName={countryName}
                placeholder="Select Country"
                searchPlaceholder="Search country..."
                disabled={isSaving}
                isLoading={isCountriesLoading}
                loadingText="Loading countries..."
                error={errors.country}
                quickAddLabel="Quick Add Country"
                onQuickAdd={(q) => {
                  setGeoInitialName(q || "");
                  setCountryModalOpen(true);
                }}
                onSelect={(opt) => {
                  const cId = opt?.id || "";
                  setCountryId(cId);
                  setCountryName(opt?.name || "");
                  setStateId("");
                  setStateName("");
                  setDistrictId("");
                  setDistrictName("");
                  setCityId("");
                  setCityName("");
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.country;
                    delete next.state;
                    delete next.district;
                    delete next.city;
                    return next;
                  });
                }}
              />

              <SearchableSelect
                label="State / Province"
                required
                options={stateOptions}
                valueId={stateId}
                valueName={stateName}
                placeholder={!countryId ? "Select Country first" : "Select State"}
                searchPlaceholder="Search state..."
                disabled={isSaving || !countryId}
                isLoading={isStatesLoading}
                loadingText="Loading states..."
                error={errors.state}
                quickAddLabel="Quick Add State"
                onQuickAdd={(q) => {
                  setGeoInitialName(q || "");
                  setStateModalOpen(true);
                }}
                onSelect={(opt) => {
                  const sId = opt?.id || "";
                  setStateId(sId);
                  setStateName(opt?.name || "");
                  setDistrictId("");
                  setDistrictName("");
                  setCityId("");
                  setCityName("");
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.state;
                    delete next.district;
                    delete next.city;
                    return next;
                  });
                }}
              />

              <SearchableSelect
                label="District"
                required={hasDistrictsForState}
                options={districtOptions}
                valueId={districtId}
                valueName={districtName}
                placeholder={
                  !stateId
                    ? "Select State first"
                    : districtsData.length === 0 && !isDistrictsLoading
                    ? "No districts"
                    : "Select District"
                }
                searchPlaceholder="Search district..."
                disabled={isSaving || !stateId}
                isLoading={isDistrictsLoading}
                loadingText="Loading districts..."
                error={errors.district}
                quickAddLabel="Quick Add District"
                onQuickAdd={(q) => {
                  setGeoInitialName(q || "");
                  setDistrictModalOpen(true);
                }}
                onSelect={(opt) => {
                  const dId = opt?.id || "";
                  setDistrictId(dId);
                  setDistrictName(opt?.name || "");
                  setCityId("");
                  setCityName("");
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.district;
                    delete next.city;
                    return next;
                  });
                }}
              />

              <SearchableSelect
                label="City / Town"
                required
                options={cityOptions}
                valueId={cityId}
                valueName={cityName}
                placeholder={
                  !stateId
                    ? "Select State first"
                    : hasDistrictsForState && !districtId
                    ? "Select District first"
                    : "Select City / Town"
                }
                searchPlaceholder="Search city / town..."
                disabled={isSaving || !stateId || (hasDistrictsForState && !districtId)}
                isLoading={isCitiesLoading}
                loadingText="Loading cities..."
                error={errors.city}
                quickAddLabel="Quick Add City / Town"
                onQuickAdd={(q) => {
                  setGeoInitialName(q || "");
                  setCityModalOpen(true);
                }}
                onSelect={(opt) => {
                  const ciId = opt?.id || "";
                  setCityId(ciId);
                  setCityName(opt?.name || "");
                  setErrors((prev) => {
                    const next = { ...prev };
                    delete next.city;
                    return next;
                  });
                }}
              />
            </div>

            {/* Street Address and GSTIN */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <label className={labelClass}>Street Address / Premises (Optional)</label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. 4th Floor, Apex Tower, Ring Road"
                  disabled={isSaving}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>GSTIN / Tax ID (Optional)</label>
                <input
                  type="text"
                  value={gstNo}
                  onChange={(e) => setGstNo(e.target.value.toUpperCase())}
                  placeholder="27AAAAA0000A1Z5"
                  disabled={isSaving}
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Planned Start Time</label>
              <input
                type="time"
                value={plannedStartTime}
                onChange={(e) => setPlannedStartTime(e.target.value)}
                disabled={isSaving}
                className={inputClass}
              />
            </div>

            <div>
              <label className={labelClass}>Planned End Time</label>
              <input
                type="time"
                value={plannedEndTime}
                onChange={(e) => setPlannedEndTime(e.target.value)}
                disabled={isSaving}
                className={inputClass}
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Purpose / Objective</label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="e.g. Product Demo, Order collection, Follow-up meeting..."
              disabled={isSaving}
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>Notes (Optional)</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any preparatory notes, reference quotes, or key discussion points"
              disabled={isSaving}
              className={inputClass}
            />
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center sm:justify-end gap-2 border-t border-border px-4 sm:px-5 py-3 sm:py-3.5 bg-surface-muted/30 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="w-full sm:w-auto rounded-xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-muted active:scale-[0.98] transition cursor-pointer text-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || isCheckingPlan || planCompleted}
            className="w-full sm:w-auto inline-flex items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-primary-foreground hover:bg-primary-hover active:scale-[0.98] shadow-md transition cursor-pointer"
          >
            {isSaving ? "Saving…" : mode === "create" ? "Add Visit" : "Save Changes"}
          </button>
        </div>
      </div>

      {/* Quick Add Party Modal */}
      <QuickAddPartyModal
        open={quickPartyModalOpen}
        initialName={quickPartyInitialName}
        defaultPartyType="visits"
        portalHome="Work Planner"
        onClose={() => {
          setQuickPartyModalOpen(false);
          setQuickPartyInitialName("");
        }}
        onSuccess={handlePartyCreated}
      />

      {/* Quick Add Country Modal */}
      {countryModalOpen && (
        <PartyCountryDetailModal
          open={countryModalOpen}
          create={true}
          initialName={geoInitialName}
          onClose={() => {
            setCountryModalOpen(false);
            setGeoInitialName("");
          }}
          onSuccess={handleCountryCreated}
        />
      )}

      {/* Quick Add State Modal */}
      {stateModalOpen && (
        <PartyStateDetailModal
          open={stateModalOpen}
          create={true}
          initialName={geoInitialName}
          defaultCountryId={countryId}
          defaultCountryName={countryName}
          onClose={() => {
            setStateModalOpen(false);
            setGeoInitialName("");
          }}
          onSuccess={handleStateCreated}
        />
      )}

      {/* Quick Add District Modal */}
      {districtModalOpen && (
        <PartyDistrictDetailModal
          open={districtModalOpen}
          create={true}
          initialName={geoInitialName}
          defaultCountryId={countryId}
          defaultStateId={stateId}
          onClose={() => {
            setDistrictModalOpen(false);
            setGeoInitialName("");
          }}
          onSuccess={handleDistrictCreated}
        />
      )}

      {/* Quick Add City Modal */}
      {cityModalOpen && (
        <PartyCityDetailModal
          open={cityModalOpen}
          create={true}
          initialName={geoInitialName}
          defaultCountryId={countryId}
          defaultStateId={stateId}
          defaultStateName={stateName}
          defaultDistrictId={districtId}
          onClose={() => {
            setCityModalOpen(false);
            setGeoInitialName("");
          }}
          onSuccess={handleCityCreated}
        />
      )}
    </div>
  );
}

export default VisitFormModal;
