"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

export interface Pin {
  lat: number;
  lng: number;
}

// A CSS pin (divIcon) instead of Leaflet's default PNG markers, which bundlers don't resolve.
const PIN_ICON = L.divIcon({
  className: "",
  html: '<span style="display:block;width:28px;height:28px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:#c9472f;border:3px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,.35)"></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

function ClickToPlace({ onPick }: { onPick: (p: Pin) => void }) {
  useMapEvents({ click: (e) => onPick({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

/** Keeps the view on the pin when it is set from outside (e.g. "use my location"). */
function FollowPin({ pin }: { pin: Pin | null }) {
  const map = useMap();
  useEffect(() => {
    if (pin) map.setView([pin.lat, pin.lng], Math.max(map.getZoom(), 16));
  }, [pin, map]);
  return null;
}

/**
 * Leaflet map (react-leaflet owns this element). OpenStreetMap tiles with the
 * required attribution. No geocoding service is called; only the pin is stored.
 */
export default function MapPickerMap({ pin, center, onChange, label }: { pin: Pin | null; center: Pin; onChange: (p: Pin) => void; label: string }) {
  const start = useMemo(() => pin ?? center, [pin, center]);
  return (
    <MapContainer
      center={[start.lat, start.lng]}
      zoom={pin ? 16 : 12}
      scrollWheelZoom={false}
      className="h-72 w-full rounded-2xl ring-1 ring-border"
      attributionControl
      aria-label={label}
    >
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        maxZoom={19}
      />
      <ClickToPlace onPick={onChange} />
      <FollowPin pin={pin} />
      {pin ? (
        <Marker
          position={[pin.lat, pin.lng]}
          icon={PIN_ICON}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const ll = (e.target as L.Marker).getLatLng();
              onChange({ lat: ll.lat, lng: ll.lng });
            },
          }}
        />
      ) : null}
    </MapContainer>
  );
}
