"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect } from "react";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";

export type MapFarm = { id: string; name: string; place: string; lat: number; lng: number; listings: string };

const activePin = L.divIcon({ className: "", html: '<div class="farm-pin is-active"></div>', iconSize: [24, 24], iconAnchor: [12, 24], popupAnchor: [0, -24] });
const pin = L.divIcon({ className: "", html: '<div class="farm-pin"></div>', iconSize: [16, 16], iconAnchor: [8, 16], popupAnchor: [0, -16] });


/** Zooms the map so every farm is in view; one farm gets a closer view of its area. */
function FitToFarms({ farms }: { farms: MapFarm[] }) {
  const map = useMap();
  useEffect(() => {
    if (farms.length === 1) map.setView([farms[0].lat, farms[0].lng], 11);
    else if (farms.length > 1) map.fitBounds(L.latLngBounds(farms.map((f) => [f.lat, f.lng])), { padding: [40, 40], maxZoom: 11 });
  }, [map, farms]);
  return null;
}

/** Flies to the chosen farm when one is picked from a list outside the map. */
function FlyTo({ farm }: { farm: MapFarm | undefined }) {
  const map = useMap();
  useEffect(() => {
    if (farm) map.flyTo([farm.lat, farm.lng], 11, { duration: 0.9 });
  }, [map, farm]);
  return null;
}

/** Interactive map of farms. Markers come from the farm records passed in; nothing is hardcoded. */
export default function FarmMap({
  farms,
  openLabel,
  tall = true,
  focusId,
  onPick,
  className,
}: {
  farms: MapFarm[];
  openLabel: string;
  tall?: boolean;
  focusId?: string | null;
  onPick?: (id: string) => void;
  className?: string;
}) {
  // One free tile source for both themes. Dark mode recolours the same tiles in CSS
  // (see globals.css), so the map never depends on a provider that needs an API key.
  const tiles = {
    url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  };
  // Start on Al Dhafra, the pilot region, wide enough to show the rest of the UAE.
  return (
    <MapContainer center={[24.0, 54.2]} zoom={7} scrollWheelZoom={false} className={className ?? `${tall ? "h-[30rem]" : "h-64"} relative z-0 w-full border border-line`}>
      <FitToFarms farms={farms} />
      <FlyTo farm={focusId ? farms.find((f) => f.id === focusId) : undefined} />
      <TileLayer key={tiles.url} url={tiles.url} attribution={tiles.attribution} />
      {farms.map((f) => (
        <Marker
          key={f.id}
          position={[f.lat, f.lng]}
          icon={f.id === focusId ? activePin : pin}
          zIndexOffset={f.id === focusId ? 500 : 0}
          eventHandlers={onPick ? { click: () => onPick(f.id) } : undefined}
        >
          <Popup>
            <strong>{f.name}</strong>
            <br />
            {f.place}
            <br />
            {f.listings}
            <br />
            <Link href={`/farms/${f.id}`}>{openLabel}</Link>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
