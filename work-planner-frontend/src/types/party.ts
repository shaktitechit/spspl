export interface PartyContact {
  name?: string;
  contact_person?: string;
  phone?: string;
  contact_number?: string;
  email?: string;
  contact_email?: string;
  alternate_phone?: string;
  department?: string;
  designation?: string;
}

export type PartyShippingAddress = {
  _id?: string;
  id?: string;
  label?: string;
  recipient_name?: string;
  phone?: string;
  gst_no?: string;
  address_line_1?: string;
  address_line_2?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  country?: string;
  is_default?: boolean;
};

export interface ZoneRecord {
  _id: string;
  id?: string;
  name: string;
  code?: string;
  is_active?: boolean;
}

export interface PartyCategoryRecord {
  _id: string;
  id?: string;
  name: string;
  description?: string;
  is_active?: boolean;
  parties_count?: number;
}

export interface PartyRecord {
  _id: string;
  id?: string;
  party_name: string;
  party_type?: string;
  contact_person?: string;
  mobile?: string;
  email?: string;
  gst_no?: string;
  drug_license_no?: string;
  billing_address?: {
    street?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    [key: string]: unknown;
  };
  shipping_address?: {
    street?: string;
    city?: string;
    district?: string;
    state?: string;
    pincode?: string;
    country?: string;
    [key: string]: unknown;
  };
  shipping_addresses?: PartyShippingAddress[];
  district?: string;
  state?: string;
  city?: string;
  country_id?: string;
  state_id?: string;
  district_id?: string;
  city_id?: string;
  zone_id?: string;
  category_id?: string;
  contacts?: PartyContact[];
  payment_terms?: string;
  is_active?: boolean;
  is_featured?: boolean;
  sra?: boolean;
  sra_from_date?: string;
  sra_to_date?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface PartyCountryRecord {
  _id: string;
  id?: string;
  name: string;
  iso_code?: string;
  phone_code?: string;
  description?: string;
  is_active?: boolean;
}

export interface PartyStateRecord {
  _id: string;
  id?: string;
  name: string;
  country?: string | PartyCountryRecord;
  code?: string;
  description?: string;
  is_active?: boolean;
}

export interface PartyDistrictRecord {
  _id: string;
  id?: string;
  name: string;
  state?: string | PartyStateRecord;
  code?: string;
  description?: string;
  is_active?: boolean;
}

export interface PartyCityRecord {
  _id: string;
  id?: string;
  name: string;
  state?: string | PartyStateRecord;
  district?: string | PartyDistrictRecord | null;
  locality_type?: "city" | "town" | "other";
  description?: string;
  is_active?: boolean;
}

export interface PartyListParams {
  search?: string;
  type?: string;
  status?: string;
  is_featured?: string;
  country_id?: string;
  state_id?: string;
  district_id?: string;
  city_id?: string;
  state?: string;
  district?: string;
  city?: string;
  page?: number | string;
  limit?: number | string;
  [key: string]: string | number | boolean | undefined;
}

export interface PartyListResponse {
  success?: boolean;
  data: PartyRecord[] | { items: PartyRecord[]; total: number; page: number; limit: number };
  total?: number;
  page?: number;
  limit?: number;
}
