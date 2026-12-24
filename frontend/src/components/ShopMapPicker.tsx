"use client";
import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";

interface ShopMapPickerProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number, city?: string) => void;
}

const CITY_JUMPS = [
  { city: "Bhopal", lat: 23.2599, lng: 77.4126 },
  { city: "Bengaluru", lat: 12.9716, lng: 77.5946 },
  { city: "Mumbai", lat: 19.076, lng: 72.8777 },
  { city: "Pune", lat: 18.5204, lng: 73.8567 },
];

export function ShopMapPicker({ lat, lng, onChange }: ShopMapPickerProps) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let active = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!active || !mapEl.current) return;
      if (mapRef.current) {
        mapRef.current.remove();
      }
      const map = L.map(mapEl.current, { scrollWheelZoom: false }).setView([lat, lng], 13);
      L.tileLayer(
        "https://server.arcgisonline.com/arcgis/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        { attribution: "Tiles &copy; Esri", maxZoom: 19 }
      ).addTo(map);

      const pinIcon = L.divIcon({
        className: "lf-map-pin",
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0B63F6;border:3px solid #FFFFFF;box-shadow:0 4px 12px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#FFFFFF;"></div></div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const marker = L.marker([lat, lng], { draggable: true, icon: pinIcon }).addTo(map);
      marker.on("dragend", () => {
        const p = marker.getLatLng();
        onChangeRef.current(p.lat, p.lng);
      });
      map.on("click", (e: any) => {
        marker.setLatLng(e.latlng);
        onChangeRef.current(e.latlng.lat, e.latlng.lng);
      });
      mapRef.current = map;
      markerRef.current = marker;
    })();
    return () => {
      active = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
    // Initialize map once; subsequent lat/lng updates handled by the sync effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (mapRef.current && markerRef.current) {
      mapRef.current.setView([lat, lng], 14);
      markerRef.current.setLatLng([lat, lng]);
    }
  }, [lat, lng]);

  const useLiveGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      onChangeRef.current(pos.coords.latitude, pos.coords.longitude);
    });
  };

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F6F8FB] p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold text-[#0F172A]">Mark Live Shop Location on Map</p>
          <p className="font-mono text-[11px] text-[#475569]">
            Pin: {lat.toFixed(5)}, {lng.toFixed(5)} · Tap map or drag marker
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={useLiveGps}
            className="rounded-lg bg-[#0B63F6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0952CC]"
          >
            Use My Live Location
          </button>
          {CITY_JUMPS.map((c) => (
            <button
              key={c.city}
              type="button"
              onClick={() => onChangeRef.current(c.lat, c.lng, c.city)}
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] hover:border-[#0B63F6]"
            >
              {c.city}
            </button>
          ))}
        </div>
      </div>
      <div ref={mapEl} className="h-[240px] w-full overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-200" />
    </div>
  );
}
