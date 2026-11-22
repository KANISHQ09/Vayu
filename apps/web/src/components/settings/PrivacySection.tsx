"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { clearDayCache } from "@/lib/day";
import { useStore } from "@/lib/store";

/** Lets people export or permanently erase everything saved in this browser. */
export function PrivacySection() {
  const router = useRouter();
  const store = useStore();
  const { t, reset } = store;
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
  );
}
