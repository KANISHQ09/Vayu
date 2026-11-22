"use client";

import { Pencil } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PrivacySection } from "@/components/settings/PrivacySection";
import { PageHeader, Segmented } from "@/components/ui";
import { useStore } from "@/lib/store";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <p className="font-medium">{label}</p>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const { t, loc, language, scale, theme, hideCigarettes, update } = useStore();

  return (
    <>
      <PageHeader title={t("settingsTitle")} />
      <section className="card divide-y divide-line">
        <Row label={t("language")}>
          <Segmented
            label={t("language")}
            value={language}
            onChange={(value) => update({ language: value })}
            options={[
              { value: "en", label: "English" },
              { value: "hi", label: "हिंदी" },
            ]}
          />
        </Row>
        <Row label={t("aqiScale")}>
          <Segmented
            label={t("aqiScale")}
            value={scale}
            onChange={(value) => update({ scale: value })}
            options={[
              { value: "cpcb", label: loc("CPCB") },
              { value: "us", label: loc("US EPA") },
            ]}
          />
        </Row>
        <Row label={t("appearance")}>
          <Segmented
            label={t("appearance")}
            value={theme}
            onChange={(value) => update({ theme: value })}
            options={[
              { value: "system", label: t("system") },
              { value: "light", label: t("light") },
              { value: "dark", label: t("dark") },
            ]}
          />
        </Row>
        <Row label={t("showCig")}>
          <Segmented
            label={t("showCig")}
            value={hideCigarettes ? "no" : "yes"}
            onChange={(value) => update({ hideCigarettes: value === "no" })}
            options={[
              { value: "yes", label: t("yes") },
              { value: "no", label: t("no") },
            ]}
          />
        </Row>
        <Row label={t("editHome")}>
          <Link href="/onboarding" className="btn-ghost">
            <Pencil size={15} aria-hidden /> {t("editHome")}
          </Link>
        </Row>
      </section>
      <PrivacySection />
    </>
  );
}
