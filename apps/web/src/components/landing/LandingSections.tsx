"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeIndianRupee,
  Clock3,
  FlaskConical,
  Languages,
  Lock,
  Scale as ScaleIcon,
  Users,
} from "lucide-react";
import Link from "next/link";
import { Logo, Reveal } from "@/components/ui";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const HOW_STEPS: [MessageKey, MessageKey][] = [
  ["how1Title", "how1Body"],
  ["how2Title", "how2Body"],
  ["how3Title", "how3Body"],
  ["how4Title", "how4Body"],
];
const FEATURES = [
  { icon: Clock3, title: "feat1Title", body: "feat1Body", wide: true },
  { icon: FlaskConical, title: "feat2Title", body: "feat2Body", wide: false },
  { icon: BadgeIndianRupee, title: "feat3Title", body: "feat3Body", wide: false },
  { icon: ScaleIcon, title: "feat4Title", body: "feat4Body", wide: false },
  { icon: Languages, title: "feat5Title", body: "feat5Body", wide: false },
  { icon: Users, title: "feat7Title", body: "feat7Body", wide: false },
  { icon: Lock, title: "feat6Title", body: "feat6Body", wide: false },
] as const;

export function HowItWorks() {
  const { t } = useStore();
  return (
    <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
      <Reveal>
        <p className="eyebrow">{t("howEyebrow")}</p>
        <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("howTitle")}
        </h2>
      </Reveal>
      <ol className="mt-12 grid gap-px overflow-hidden rounded-xl2 border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        {HOW_STEPS.map(([title, body], index) => (
          <li key={title} className="list-none bg-panel p-6">
            <Reveal delay={index * 0.07}>
              <span className="font-display text-3xl font-semibold text-dawn">{index + 1}</span>
              <h3 className="mt-5 font-semibold">{t(title)}</h3>
              <p className="mt-1.5 text-sm text-soft">{t(body)}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Features() {
  const { t } = useStore();
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:pb-28">
      <Reveal>
        <p className="eyebrow">{t("featEyebrow")}</p>
        <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("featTitle")}
        </h2>
      </Reveal>
      <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((feature, index) => (
          <Reveal key={feature.title} delay={index * 0.05} className={feature.wide ? "lg:col-span-2" : ""}>
            <motion.article whileHover={{ y: -3 }} className="card h-full p-6">
              <feature.icon size={22} className="text-clear" aria-hidden />
              <h3 className="mt-4 font-semibold">{t(feature.title)}</h3>
              <p className="mt-1.5 text-sm text-soft">{t(feature.body)}</p>
            </motion.article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

export function FinalCta({ href }: { href: string }) {
  const { t } = useStore();
  return (
    <section className="px-4 pb-20 sm:px-6">
      <Reveal className="grain relative mx-auto max-w-6xl overflow-hidden rounded-xl3 bg-ink px-6 py-16 text-center text-canvas sm:py-20">
        <h2 className="mx-auto max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          {t("ctaTitle")}
        </h2>
        <p className="mt-3 opacity-75">{t("ctaBody")}</p>
        <Link href={href} className="btn mt-7 bg-canvas text-ink hover:opacity-90">
          {t("start")} <ArrowRight size={16} aria-hidden />
        </Link>
      </Reveal>
    </section>
  );
}

export function LandingFooter() {
  const { t } = useStore();
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-7 text-xs text-faint sm:px-6">
        <Logo />
        <div className="sm:text-right">
          <p>{t("footerNote")}</p>
          <p className="mt-0.5">{t("footerData")}</p>
        </div>
      </div>
    </footer>
  );
}
