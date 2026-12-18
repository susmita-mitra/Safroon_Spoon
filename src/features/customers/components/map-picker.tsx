"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { LocateFixed, MapPin, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Pin } from "./map-picker-map";

// Leaflet touches `window`: load it only in the browser, only when this form is shown.
const MapPickerMap = dynamic(() => import("./map-picker-map"), {
  ssr: false,
  loading: () => <div className="h-72 w-full animate-pulse rounded-2xl bg-muted" />,
});

/** Rough default view per supported country (no geocoding service is used). */
const CENTER: Record<string, Pin> = {
  BD: { lat: 23.8103, lng: 90.4125 },
  GB: { lat: 51.5072, lng: -0.1276 },
  US: { lat: 40.7128, lng: -74.006 },
  CA: { lat: 43.6532, lng: -79.3832 },
  AE: { lat: 25.2048, lng: 55.2708 },
  AU: { lat: -33.8688, lng: 151.2093 },
};

/**
 * Optional map pin for an address: tap the map or drag the pin, or use the
 * device location. The typed address stays the source of truth; the pin helps
 * the kitchen find the door. Keyboard users can skip it entirely.
 */
export function MapPicker({ pin, countryCode, onChange }: { pin: Pin | null; countryCode: string; onChange: (p: Pin | null) => void }) {
  const t = useTranslations("customers.addresses.map");
  const [open, setOpen] = useState(pin !== null);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<null | "geoInsecure" | "geoDenied" | "geoError">(null);

  const locate = () => {
    // Browsers only share location on https or localhost: a phone opening http://192.168.x.x gets nothing.
    if (!window.isSecureContext) return setGeoError("geoInsecure");
    if (!("geolocation" in navigator)) return setGeoError("geoError");
    setLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setOpen(true);
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setLocating(false);
        setOpen(true);
        setGeoError(err.code === err.PERMISSION_DENIED ? "geoDenied" : "geoError");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  return (
    <section className="space-y-3 rounded-2xl border border-border p-4" aria-labelledby="map-pin-h">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="map-pin-h" className="flex items-center gap-2 text-sm font-semibold">
          <MapPin aria-hidden className="size-4 text-brand" /> {t("title")} <span className="font-normal text-muted-foreground">({t("optional")})</span>
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={locate} disabled={locating} aria-busy={locating}>
            <LocateFixed aria-hidden className="size-4" /> {t("useLocation")}
          </Button>
          {!open ? (
            <Button type="button" variant="outline" size="sm" className="rounded-full" onClick={() => setOpen(true)}>
              {t("openMap")}
            </Button>
          ) : null}
          {pin ? (
            <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={() => onChange(null)}>
              <X aria-hidden className="size-4" /> {t("remove")}
            </Button>
          ) : null}
        </div>
      </div>
      {open ? (
        <>
          <MapPickerMap pin={pin} center={CENTER[countryCode] ?? CENTER.BD} onChange={onChange} label={t("mapLabel")} />
          <p className="text-xs text-muted-foreground">{t("hint")}</p>
        </>
      ) : null}
      <p role="status" className="text-sm">
        {geoError ? (
          <span className="font-medium text-destructive">{t(geoError)}</span>
        ) : pin ? (
          <span className="text-foreground/80">{t("pinned", { lat: pin.lat.toFixed(5), lng: pin.lng.toFixed(5) })}</span>
        ) : (
          <span className="text-muted-foreground">{t("noPin")}</span>
        )}
      </p>
    </section>
  );
}
