"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PageHeader, Segmented } from "@/components/ui";
import { clearDayCache } from "@/lib/day";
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
  const router = useRouter();
  const store = useStore();
  const { t, loc, language, scale, theme, hideCigarettes, update, reset } = store;
  const [confirming, setConfirming] = useState(false);

  const exportData = () => {
    const { household, language: lang, scale: aqi, done, journal } = store;
    const blob = new Blob(
      [
        JSON.stringify(
          { exported_at: new Date().toISOString(), household, language: lang, scale: aqi, done, journal },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "vayu-my-data.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const erase = () => {
    clearDayCache();
    reset();
    router.replace("/");
  };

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

      <section className="card mt-4 p-5">
        <h2 className="font-display text-xl font-semibold">{t("privacy")}</h2>
        <p className="mt-1.5 max-w-2xl text-sm text-soft">{t("privacyBody")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-ghost" onClick={exportData}>
            <Download size={15} aria-hidden /> {t("exportData")}
          </button>
          <button className="btn-ghost" onClick={() => setConfirming(true)}>
            <Trash2 size={15} aria-hidden /> {t("deleteData")}
          </button>
        </div>
        <AnimatePresence>
          {confirming && (
            <motion.div
              role="alertdialog"
              aria-label={t("deleteData")}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="mt-4 rounded-xl border border-dawn/50 bg-dawn/10 p-4">
                <p className="text-sm">{t("confirmDelete")}</p>
                <div className="mt-3 flex gap-2">
                  <button className="btn-ghost" onClick={() => setConfirming(false)}>
                    {t("cancel")}
                  </button>
                  <button className="btn-primary" onClick={erase}>
                    {t("confirm")}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </>
  );
}
