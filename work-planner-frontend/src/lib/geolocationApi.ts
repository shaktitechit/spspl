import { GEOLOCATION_SERVICE_URL } from "@/lib/env";
import { readSessionFromStorage } from "@/utils/authStorage";

function authHeaders(): Record<string, string> {
  const token = readSessionFromStorage()?.token;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function geocodeAddress(address: string): Promise<{
  lat: number;
  lng: number;
  formatted_address?: string;
  place_id?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  pincode?: string;
} | null> {
  if (!address.trim()) return null;
  try {
    const res = await fetch(`${GEOLOCATION_SERVICE_URL}/api/geolocation/geocode`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ address: address.trim() }),
    });
    const json = await res.json().catch(() => ({}));
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function reverseGeocodeCoords(lat: number, lng: number): Promise<{
  formatted_address?: string;
  city?: string;
  district?: string;
  state?: string;
  country?: string;
  place_id?: string;
} | null> {
  try {
    const res = await fetch(`${GEOLOCATION_SERVICE_URL}/api/geolocation/reverse-geocode`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ lat, lng }),
    });
    const json = await res.json().catch(() => ({}));
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function searchPlaces(input: string): Promise<
  Array<{ place_id: string; description: string; main_text: string; secondary_text: string }>
> {
  if (!input.trim()) return [];
  try {
    const res = await fetch(
      `${GEOLOCATION_SERVICE_URL}/api/geolocation/places/autocomplete?input=${encodeURIComponent(input.trim())}`,
      { headers: authHeaders() }
    );
    const json = await res.json().catch(() => ({}));
    return Array.isArray(json?.data) ? json.data : [];
  } catch {
    return [];
  }
}

export async function getPlaceDetails(placeId: string): Promise<{
  place_id: string;
  name?: string;
  formatted_address: string;
  lat: number;
  lng: number;
} | null> {
  if (!placeId) return null;
  try {
    const res = await fetch(
      `${GEOLOCATION_SERVICE_URL}/api/geolocation/places/details?place_id=${encodeURIComponent(placeId)}`,
      { headers: authHeaders() }
    );
    const json = await res.json().catch(() => ({}));
    return json?.data || null;
  } catch {
    return null;
  }
}

export async function sendLocationPing(payload: {
  lat: number;
  lng: number;
  accuracy?: number;
  work_plan_id?: string;
  source?: string;
  address?: string;
}) {
  try {
    await fetch(`${GEOLOCATION_SERVICE_URL}/api/geolocation/ping`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking ping
  }
}
