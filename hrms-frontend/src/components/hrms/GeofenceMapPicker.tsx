"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin, Search } from "lucide-react";
import type L from "leaflet";
import {
  useLazyGetGeoPlaceDetailsQuery,
  useLazySearchGeoPlacesQuery,
  useReverseGeocodeMutation,
} from "@/store/api/attendanceApiSlice";
import type { GeofenceZone } from "@/types/hrms";

export function GeofenceMapPicker({
  latitude,
  longitude,
  radiusMeters,
  otherZones = [],
  onSelectLocation,
}: {
  latitude: number;
  longitude: number;
  radiusMeters: number;
  otherZones?: GeofenceZone[];
  onSelectLocation: (lat: number, lng: number, address?: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const othersLayerRef = useRef<L.LayerGroup | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [triggerSearch, { data: searchRes }] = useLazySearchGeoPlacesQuery();
  const [triggerDetails] = useLazyGetGeoPlaceDetailsQuery();
  const [reverseGeocode] = useReverseGeocodeMutation();

  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const centerLat = latitude || 19.076;
  const centerLng = longitude || 72.8777;

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const leaflet = (await import("leaflet")).default;
      await import("leaflet/dist/leaflet.css");
      if (cancelled || !containerRef.current) return;

      const map = leaflet.map(containerRef.current).setView([centerLat, centerLng], 15);
      leaflet
        .tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
        })
        .addTo(map);

      const pinIcon = leaflet.divIcon({
        className: "",
        html: `<div style="width:18px;height:18px;border-radius:9999px;background:#7c3aed;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>`,
        iconSize: [18, 18],
        iconAnchor: [9, 9],
      });

      const marker = leaflet
        .marker([centerLat, centerLng], { draggable: true, icon: pinIcon })
        .addTo(map);

      const circle = leaflet
        .circle([centerLat, centerLng], {
          radius: radiusMeters || 200,
          color: "#7c3aed",
          fillColor: "#7c3aed",
          fillOpacity: 0.18,
          weight: 2,
        })
        .addTo(map);

      const othersLayer = leaflet.layerGroup().addTo(map);

      const handlePick = async (lat: number, lng: number) => {
        const roundedLat = Number(lat.toFixed(6));
        const roundedLng = Number(lng.toFixed(6));
        marker.setLatLng([roundedLat, roundedLng]);
        circle.setLatLng([roundedLat, roundedLng]);
        onSelectRef.current(roundedLat, roundedLng);
        try {
          const res = await reverseGeocode({
            latitude: roundedLat,
            longitude: roundedLng,
          }).unwrap();
          if (res?.data?.formattedAddress) {
            onSelectRef.current(roundedLat, roundedLng, res.data.formattedAddress);
          }
        } catch {
          // ignore reverse geocode errors
        }
      };

      map.on("click", (e: L.LeafletMouseEvent) => {
        void handlePick(e.latlng.lat, e.latlng.lng);
      });

      marker.on("dragend", () => {
        const pos = marker.getLatLng();
        void handlePick(pos.lat, pos.lng);
      });

      mapRef.current = map;
      markerRef.current = marker;
      circleRef.current = circle;
      othersLayerRef.current = othersLayer;
    }

    void initMap();
    return () => {
      cancelled = true;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync pin & radius circle when coordinates or radius change
  useEffect(() => {
    if (!mapRef.current || !markerRef.current || !circleRef.current) return;
    markerRef.current.setLatLng([centerLat, centerLng]);
    circleRef.current.setLatLng([centerLat, centerLng]);
    circleRef.current.setRadius(radiusMeters || 200);
    mapRef.current.panTo([centerLat, centerLng]);
  }, [centerLat, centerLng, radiusMeters]);

  // Render other active geofences
  useEffect(() => {
    let mounted = true;
    async function renderOthers() {
      if (!othersLayerRef.current) return;
      const leaflet = (await import("leaflet")).default;
      if (!mounted || !othersLayerRef.current) return;
      othersLayerRef.current.clearLayers();
      for (const z of otherZones) {
        if (!z.isActive) continue;
        leaflet
          .circle([z.latitude, z.longitude], {
            radius: z.radiusMeters || 200,
            color: "#64748b",
            fillColor: "#64748b",
            fillOpacity: 0.08,
            dashArray: "4 4",
            weight: 1.5,
          })
          .bindTooltip(`${z.name} (${z.radiusMeters}m)`)
          .addTo(othersLayerRef.current);
      }
    }
    void renderOthers();
    return () => {
      mounted = false;
    };
  }, [otherZones]);

  const suggestions = searchRes?.data ?? [];

  return (
    <div className="space-y-3">
      {/* Place Search via geolocation-service */}
      <div className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Search address or landmark via geolocation-service..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim().length >= 3) {
                  void triggerSearch(e.target.value.trim());
                }
              }}
              className="w-full rounded-xl border border-border bg-background pl-8 pr-3 py-2 text-xs text-foreground"
            />
          </div>
        </div>

        {suggestions.length > 0 && searchQuery.trim().length >= 3 && (
          <div className="absolute left-0 right-0 top-full z-[1000] mt-1 max-h-44 overflow-y-auto rounded-xl border border-border bg-card shadow-xl divide-y divide-border">
            {suggestions.map((s) => (
              <button
                key={s.placeId}
                type="button"
                onClick={async () => {
                  setSearchQuery("");
                  try {
                    const res = await triggerDetails(s.placeId).unwrap();
                    if (res?.data) {
                      onSelectLocation(
                        res.data.latitude,
                        res.data.longitude,
                        res.data.formattedAddress || s.description
                      );
                    }
                  } catch {
                    // ignore
                  }
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-surface-muted cursor-pointer"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" />
                <span className="truncate">{s.description}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Leaflet Map */}
      <div
        ref={containerRef}
        className="h-80 w-full rounded-2xl border border-border overflow-hidden z-0"
      />
      <p className="text-[11px] text-muted">
        Click anywhere on the map or drag the purple pin to pick coordinates. The shaded circle
        visualizes the exact <strong>{radiusMeters}m</strong> geofence radius.
      </p>
    </div>
  );
}
