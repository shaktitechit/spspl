"use client";

import { useEffect, useRef } from "react";
import type LType from "leaflet";
import "leaflet/dist/leaflet.css";
import type { LocationMovementPoint } from "@/types/hrms";

export function LiveLocationMap({
  latitude,
  longitude,
  address,
  movements = [],
}: {
  latitude: number | null;
  longitude: number | null;
  address?: string;
  movements?: LocationMovementPoint[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LType.Map | null>(null);
  const layerGroupRef = useRef<LType.LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function initMap() {
      if (!containerRef.current || mapRef.current) return;
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const centerLat = latitude ?? movements[movements.length - 1]?.latitude ?? 20.5937;
      const centerLon = longitude ?? movements[movements.length - 1]?.longitude ?? 78.9629;

      const map = L.map(containerRef.current, {
        center: [centerLat, centerLon],
        zoom: 15,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19,
      }).addTo(map);

      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      renderLayers(L, map, group);
    }

    async function renderLayers(L: typeof LType, map: LType.Map, group: LType.LayerGroup) {
      group.clearLayers();

      const validPoints = movements.filter(
        (m) => Number.isFinite(m.latitude) && Number.isFinite(m.longitude)
      );

      if (validPoints.length > 0) {
        const latLngs: LType.LatLngExpression[] = validPoints.map((m) => [m.latitude, m.longitude]);
        L.polyline(latLngs, {
          color: "#2563eb",
          weight: 4,
          opacity: 0.85,
        }).addTo(group);

        validPoints.forEach((pt, idx) => {
          const isStart = idx === 0;
          const isLatest = idx === validPoints.length - 1;
          const timeStr = new Date(pt.recordedAt).toLocaleTimeString();

          if (isLatest) {
            L.circleMarker([pt.latitude, pt.longitude], {
              radius: 9,
              color: "#ffffff",
              weight: 3,
              fillColor: "#10b981",
              fillOpacity: 1,
            })
              .bindPopup(
                `<div style="font-size:12px;"><strong>Live Position</strong><br/>${timeStr}<br/>${
                  pt.address || `${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}`
                }</div>`
              )
              .addTo(group);
          } else {
            L.circleMarker([pt.latitude, pt.longitude], {
              radius: isStart ? 7 : 4,
              color: isStart ? "#1e40af" : "#3b82f6",
              weight: 2,
              fillColor: isStart ? "#60a5fa" : "#93c5fd",
              fillOpacity: 0.9,
            })
              .bindPopup(
                `<div style="font-size:11px;"><strong>${isStart ? "Start" : `Point #${idx + 1}`}</strong><br/>${timeStr}<br/>${
                  pt.address || `${pt.latitude.toFixed(5)}, ${pt.longitude.toFixed(5)}`
                }</div>`
              )
              .addTo(group);
          }
        });

        const bounds = L.latLngBounds(latLngs);
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 16 });
      } else if (latitude !== null && longitude !== null) {
        L.circleMarker([latitude, longitude], {
          radius: 9,
          color: "#ffffff",
          weight: 3,
          fillColor: "#10b981",
          fillOpacity: 1,
        })
          .bindPopup(
            `<div style="font-size:12px;"><strong>Last Known Position</strong><br/>${
              address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
            }</div>`
          )
          .addTo(group);
        map.setView([latitude, longitude], 15);
      }
    }

    if (mapRef.current && layerGroupRef.current) {
      import("leaflet").then(({ default: L }) => {
        if (mapRef.current && layerGroupRef.current) {
          renderLayers(L, mapRef.current, layerGroupRef.current);
        }
      });
    } else {
      void initMap();
    }

    return () => {
      cancelled = true;
    };
  }, [latitude, longitude, address, movements]);

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="h-80 w-full rounded-xl border border-border overflow-hidden z-0"
    />
  );
}
