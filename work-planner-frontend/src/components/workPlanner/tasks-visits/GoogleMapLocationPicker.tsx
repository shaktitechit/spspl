"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Crosshair, ExternalLink, Loader2, MapPin, Search } from "lucide-react";
import {
  geocodeAddress,
  getPlaceDetails,
  reverseGeocodeCoords,
  searchPlaces,
} from "@/lib/geolocationApi";

function buildLeafletHtml(initialLat: number, initialLng: number, initialZoom: number) {
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    var map = L.map('map').setView([${initialLat}, ${initialLng}], ${initialZoom});
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);
    var marker = L.marker([${initialLat}, ${initialLng}], { draggable: true }).addTo(map);

    function emitPick(latlng) {
      window.parent.postMessage({
        type: 'leafletLocationPicked',
        lat: Number(latlng.lat.toFixed(6)),
        lng: Number(latlng.lng.toFixed(6))
      }, '*');
    }

    map.on('click', function(e) {
      marker.setLatLng(e.latlng);
      emitPick(e.latlng);
    });

    marker.on('dragend', function() {
      emitPick(marker.getLatLng());
    });

    window.addEventListener('message', function(event) {
      var data = event.data;
      if (data && data.type === 'setCenter' && typeof data.lat === 'number' && typeof data.lng === 'number') {
        var nextZoom = typeof data.zoom === 'number' ? data.zoom : 15;
        map.setView([data.lat, data.lng], nextZoom);
        marker.setLatLng([data.lat, data.lng]);
      }
    });
  </script>
</body>
</html>`;
}

export function GoogleMapLocationPicker({
  label = "Pick Location on Google Map (Admin / Senior)",
  lat,
  lng,
  address: rawAddress,
  defaultAddress: rawDefaultAddress = "",
  onChangeLocation,
}: {
  label?: string;
  lat: number | null;
  lng: number | null;
  address: string;
  defaultAddress?: string;
  onChangeLocation: (next: { lat: number | null; lng: number | null; address: string }) => void;
}) {
  const address = typeof rawAddress === "string" ? rawAddress : "";
  const defaultAddress = typeof rawDefaultAddress === "string" ? rawDefaultAddress : "";
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    Array<{ place_id: string; description: string; main_text: string; secondary_text: string }>
  >([]);
  const [searching, setSearching] = useState(false);
  const [geocodingDefault, setGeocodingDefault] = useState(false);
  const autoGeocodedRef = useRef<string>("");
  const onChangeRef = useRef(onChangeLocation);
  onChangeRef.current = onChangeLocation;

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const clientKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  const recenterOnPartyAddress = useCallback(async (addr: string) => {
    const trimmed = addr.trim();
    if (!trimmed) return;
    setGeocodingDefault(true);
    try {
      const geo = await geocodeAddress(trimmed);
      if (geo && typeof geo.lat === "number" && typeof geo.lng === "number") {
        onChangeRef.current({
          lat: geo.lat,
          lng: geo.lng,
          address: geo.formatted_address || trimmed,
        });
      }
    } finally {
      setGeocodingDefault(false);
    }
  }, []);

  // Auto-geocode the visit's party address when modal opens without coordinates
  useEffect(() => {
    const trimmed = defaultAddress.trim();
    if (!trimmed) return;
    if (lat !== null && lng !== null) return;
    if (autoGeocodedRef.current === trimmed) return;
    autoGeocodedRef.current = trimmed;
    void recenterOnPartyAddress(trimmed);
  }, [defaultAddress, lat, lng, recenterOnPartyAddress]);

  // Listen for interactive Leaflet iframe pin picks
  useEffect(() => {
    if (clientKey || typeof window === "undefined") return;
    const handleMessage = (event: MessageEvent) => {
      const data = event.data;
      if (
        data &&
        data.type === "leafletLocationPicked" &&
        typeof data.lat === "number" &&
        typeof data.lng === "number"
      ) {
        const pickedLat = data.lat;
        const pickedLng = data.lng;
        onChangeRef.current({
          lat: pickedLat,
          lng: pickedLng,
          address: `${pickedLat.toFixed(5)}, ${pickedLng.toFixed(5)}`,
        });
        void reverseGeocodeCoords(pickedLat, pickedLng).then((geo) => {
          if (geo?.formatted_address) {
            onChangeRef.current({
              lat: pickedLat,
              lng: pickedLng,
              address: geo.formatted_address,
            });
          }
        });
      }
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [clientKey]);

  // Keep Leaflet iframe centered when lat/lng updates
  useEffect(() => {
    if (clientKey || lat === null || lng === null) return;
    iframeRef.current?.contentWindow?.postMessage(
      { type: "setCenter", lat, lng, zoom: 15 },
      "*"
    );
  }, [clientKey, lat, lng]);

  // Load interactive Google Maps JS if client key is configured
  useEffect(() => {
    if (!clientKey || typeof window === "undefined" || !mapContainerRef.current) return;
    let cancelled = false;

    const initMap = () => {
      if (cancelled || !mapContainerRef.current || !(window as any).google?.maps) return;
      const gmaps = (window as any).google.maps;
      const center = { lat: lat ?? 22.7196, lng: lng ?? 75.8577 };
      if (!mapInstanceRef.current) {
        mapInstanceRef.current = new gmaps.Map(mapContainerRef.current, {
          center,
          zoom: lat !== null ? 15 : 5,
          mapTypeControl: false,
          streetViewControl: false,
        });
        markerRef.current = new gmaps.Marker({
          position: center,
          map: mapInstanceRef.current,
          draggable: true,
        });
        mapInstanceRef.current.addListener("click", (e: any) => {
          const clickLat = e.latLng.lat();
          const clickLng = e.latLng.lng();
          markerRef.current.setPosition({ lat: clickLat, lng: clickLng });
          void reverseGeocodeCoords(clickLat, clickLng).then((geo) => {
            onChangeRef.current({
              lat: clickLat,
              lng: clickLng,
              address: geo?.formatted_address || `${clickLat.toFixed(5)}, ${clickLng.toFixed(5)}`,
            });
          });
        });
        markerRef.current.addListener("dragend", (e: any) => {
          const dLat = e.latLng.lat();
          const dLng = e.latLng.lng();
          void reverseGeocodeCoords(dLat, dLng).then((geo) => {
            onChangeRef.current({
              lat: dLat,
              lng: dLng,
              address: geo?.formatted_address || `${dLat.toFixed(5)}, ${dLng.toFixed(5)}`,
            });
          });
        });
      } else if (lat !== null && lng !== null) {
        const pos = { lat, lng };
        mapInstanceRef.current.setCenter(pos);
        mapInstanceRef.current.setZoom(15);
        markerRef.current?.setPosition(pos);
      }
    };

    if ((window as any).google?.maps) {
      initMap();
    } else if (!document.getElementById("google-maps-js-sdk")) {
      const script = document.createElement("script");
      script.id = "google-maps-js-sdk";
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(clientKey)}`;
      script.async = true;
      script.onload = initMap;
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
    };
  }, [clientKey, lat, lng]);

  const initialLeafletDoc = useMemo(
    () => buildLeafletHtml(lat ?? 22.7196, lng ?? 75.8577, lat !== null ? 15 : 5),
    // Keep stable so iframe does not reload on every pin drag
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  async function handleSearch() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const list = await searchPlaces(query);
      setResults(list);
    } finally {
      setSearching(false);
    }
  }

  const embedQuery =
    lat !== null && lng !== null
      ? `${lat},${lng}`
      : address.trim()
        ? encodeURIComponent(address.trim())
        : "India";

  return (
    <div className="space-y-2.5 rounded-xl border border-border bg-surface-muted/40 p-3.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="font-bold text-foreground flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-primary" />
          <span>{label}</span>
          {geocodingDefault && (
            <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary">
              <Loader2 className="h-3 w-3 animate-spin" />
              Loading party location...
            </span>
          )}
        </label>
        <div className="flex items-center gap-2">
          {defaultAddress.trim() && (
            <button
              type="button"
              disabled={geocodingDefault}
              onClick={() => void recenterOnPartyAddress(defaultAddress)}
              className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-1 text-[10px] font-bold text-primary hover:bg-primary/20 cursor-pointer disabled:opacity-50"
            >
              <Crosshair className="h-3 w-3" />
              <span>Party Address</span>
            </button>
          )}
          {(lat !== null && lng !== null) || address ? (
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${embedQuery}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-primary hover:underline"
            >
              <span>Open Google Maps</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          ) : null}
        </div>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void handleSearch();
            }
          }}
          placeholder="Search Google Places (hospital, clinic, area)..."
          className="flex-1 rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
        />
        <button
          type="button"
          disabled={searching}
          onClick={() => void handleSearch()}
          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-bold text-primary-foreground cursor-pointer disabled:opacity-50"
        >
          <Search className="h-3.5 w-3.5" />
          <span>{searching ? "..." : "Search"}</span>
        </button>
      </div>

      {results.length > 0 && (
        <div className="max-h-36 overflow-y-auto divide-y divide-border rounded-lg border border-border bg-card">
          {results.map((p) => (
            <button
              key={p.place_id}
              type="button"
              onClick={async () => {
                const details = await getPlaceDetails(p.place_id);
                if (details) {
                  onChangeLocation({
                    lat: details.lat,
                    lng: details.lng,
                    address: details.formatted_address,
                  });
                  setQuery(details.formatted_address);
                  setResults([]);
                }
              }}
              className="w-full text-left px-3 py-2 hover:bg-surface-muted cursor-pointer"
            >
              <div className="font-semibold text-foreground">{p.main_text}</div>
              <div className="text-[10px] text-muted">{p.secondary_text}</div>
            </button>
          ))}
        </div>
      )}

      {/* Live Interactive Map (click or drag pin to pick location) */}
      {clientKey ? (
        <div
          ref={mapContainerRef}
          className="w-full h-52 rounded-lg border border-border bg-card overflow-hidden"
        />
      ) : (
        <iframe
          ref={iframeRef}
          title="Interactive Map Location Picker"
          srcDoc={initialLeafletDoc}
          className="w-full h-52 rounded-lg border border-border bg-card"
        />
      )}
      <p className="text-[10px] text-muted">
        Click anywhere on the map or drag the pin to pick the exact check-in/check-out location.
      </p>

      <div className="grid grid-cols-2 gap-2">
        <input
          type="number"
          step="any"
          value={lat ?? ""}
          onChange={(e) =>
            onChangeLocation({
              lat: e.target.value === "" ? null : Number(e.target.value),
              lng,
              address,
            })
          }
          placeholder="Latitude"
          className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
        />
        <input
          type="number"
          step="any"
          value={lng ?? ""}
          onChange={(e) =>
            onChangeLocation({
              lat,
              lng: e.target.value === "" ? null : Number(e.target.value),
              address,
            })
          }
          placeholder="Longitude"
          className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground outline-none focus:border-primary"
        />
      </div>

      <input
        type="text"
        value={address}
        onChange={(e) => onChangeLocation({ lat, lng, address: e.target.value })}
        placeholder="Selected or manual address..."
        className="w-full rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary"
      />
    </div>
  );
}
