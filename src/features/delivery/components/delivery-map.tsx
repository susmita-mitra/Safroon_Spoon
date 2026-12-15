"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, Tooltip } from "react-leaflet";

export interface MapPin { lat: number; lng: number; label: string; kind: "kitchen" | "dropoff" }

const icon = (color: string) =>
  L.divIcon({
    className: "",
    html: `<span style="display:block;width:26px;height:26px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${color};border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35)"></span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 26],
  });
const ICONS = { kitchen: icon("#0b5d44"), dropoff: icon("#c9472f") };

/** Static two-pin map (OpenStreetMap tiles). No live position — tracking is a status timeline. */
export default function DeliveryMap({ pins, label }: { pins: MapPin[]; label: string }) {
  const bounds = L.latLngBounds(pins.map((p) => [p.lat, p.lng] as [number, number]));
  return (
    <MapContainer
      {...(pins.length > 1 ? { bounds, boundsOptions: { padding: [40, 40] } } : { center: [pins[0].lat, pins[0].lng] as [number, number], zoom: 15 })}
      scrollWheelZoom={false}
      className="h-64 w-full rounded-2xl ring-1 ring-border"
      aria-label={label}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      {pins.map((p) => (
        <Marker key={p.kind} position={[p.lat, p.lng]} icon={ICONS[p.kind]} title={p.label} alt={p.label}>
          <Tooltip>{p.label}</Tooltip>
        </Marker>
      ))}
    </MapContainer>
  );
}
