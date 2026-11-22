"use client";

import { LocateFixed } from "lucide-react";
import { useState } from "react";
import { nearestCity } from "@/lib/geo";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { City } from "@/lib/types";
import { Choices } from "./fields";
import type { StepProps } from "./types";

const LOCATION_TIMEOUT_MS = 8000;
const LOCATION_MAX_AGE_MS = 600_000;

type LocationStatus = "idle" | "locating" | "found" | "far" | "denied";
const LOCATION_MESSAGE: Partial<Record<LocationStatus, MessageKey>> = {
  locating: "locating",
  far: "locationFar",
  denied: "locationDenied",
};

export function CityStep({ draft, set, cities }: StepProps & { cities: City[] }) {
  const { t, language } = useStore();
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [foundName, setFoundName] = useState("");

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setStatus("denied");
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const city = nearestCity(coords.latitude, coords.longitude, cities);
        if (!city) {
          setStatus("far");
          return;
        }
        set("city", city.id);
        setFoundName(city.name[language]);
        setStatus("found");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: LOCATION_MAX_AGE_MS },
    );
  };

  const messageKey = LOCATION_MESSAGE[status];
  return (
    <>
      <button type="button" className="btn-ghost mb-1 w-full" disabled={status === "locating"} onClick={locate}>
        <LocateFixed size={16} aria-hidden /> {t("useLocation")}
      </button>
      <p className="mb-3 min-h-5 text-xs text-soft" role="status">
        {status === "found" ? `${t("locationFound")} ${foundName}` : messageKey ? t(messageKey) : t("locationPrivacy")}
      </p>
      <Choices
        columns="grid-cols-2 sm:grid-cols-3"
        value={draft.city}
        onChange={(value) => set("city", value)}
        options={cities.map((city) => ({ value: city.id, label: city.name[language] }))}
      />
    </>
  );
}
