"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import Link from "next/link";
import { useEffect, useState } from "react";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";

export type MapFarm = { id: string; name: string; place: string; lat: number; lng: number; listings: string };

const pin = L.divIcon({ className: "", html: '<div class="farm-pin"></div>', iconSize: [16, 16], iconAnchor: [8, 16], popupAnchor: [0, -16] });

/** True when the page is currently shown in dark colours, by choice or by system setting. */
function useDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const read = () => {
      const chosen = document.documentElement.getAttribute("data-theme");
      setDark(chosen ? chosen === "dark" : media.matches);
    };
    read();
    media.addEventListener("change", read);
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      media.removeEventListener("change", read);
      observer.disconnect();
    };
  }, []);
  return dark;
}

/** Interactive map of farms. Markers come from the farm records passed in; nothing is hardcoded. */
export default function FarmMap({ farms, openLabel }: { farms: MapFarm[]; openLabel: string }) {
  const dark = useDark();
  const tiles = dark
    ? {
        url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      }
    : {
        url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      };
  // Start on Al Dhafra, the pilot region, wide enough to show the rest of the UAE.
  return (
    <MapContainer center={[24.0, 54.2]} zoom={7} scrollWheelZoom={false} className="h-[26rem] w-full border border-line">
      <TileLayer key={tiles.url} url={tiles.url} attribution={tiles.attribution} />
      {farms.map((f) => (
        <Marker key={f.id} position={[f.lat, f.lng]} icon={pin}>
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
