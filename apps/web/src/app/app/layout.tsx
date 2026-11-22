"use client";

import { motion } from "framer-motion";
import { BookHeart, CalendarClock, Home, MessageCircle, Recycle, Settings, Sun, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { Logo, Skeleton } from "@/components/ui";
import { DayProvider } from "@/lib/day";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const NAV: { href: string; label: MessageKey; icon: typeof Home }[] = [
  { href: "/app", label: "navToday", icon: Sun },
  { href: "/app/plan", label: "navPlan", icon: CalendarClock },
  { href: "/app/indoor", label: "navIndoor", icon: Home },
  { href: "/app/alternatives", label: "navSwitch", icon: Recycle },
  { href: "/app/community", label: "navCommunity", icon: Users },
  { href: "/app/assistant", label: "navAsk", icon: MessageCircle },
  { href: "/app/journal", label: "navJournal", icon: BookHeart },
];

function NavLink({ item, compact }: { item: (typeof NAV)[number]; compact?: boolean }) {
  const pathname = usePathname();
  const { t } = useStore();
  const active = item.href === "/app" ? pathname === "/app" : pathname.startsWith(item.href);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center rounded-xl transition ${compact ? "min-h-14 min-w-0 flex-1 flex-col justify-center gap-0.5 text-[11px]" : "min-h-11 gap-3 px-3 text-sm"} font-medium ${active ? "text-ink" : "text-faint hover:text-ink"}`}
    >
      {active && (
        <motion.span
          layoutId={compact ? "nav-pill-mobile" : "nav-pill"}
          className="absolute inset-0 rounded-xl bg-raised"
          transition={{ type: "spring", stiffness: 420, damping: 34 }}
        />
      )}
      <Icon size={compact ? 19 : 18} className="relative" aria-hidden />
      <span className="relative max-w-full truncate">{t(item.label)}</span>
    </Link>
  );
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { ready, household, t } = useStore();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (ready && !household) router.replace("/onboarding");
  }, [ready, household, router]);

  if (!ready || !household) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-6">
        <Skeleton className="h-12 w-48" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  return (
    <DayProvider>
      <div className="min-h-[100svh] lg:grid lg:grid-cols-[232px_1fr]">
        <aside className="sticky top-0 hidden h-[100svh] flex-col border-r border-line p-4 lg:flex">
          <div className="px-2 py-1">
            <Logo href="/" />
          </div>
          <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label={t("navMain")}>
            {NAV.map((item) => (
              <NavLink key={item.href} item={item} />
            ))}
          </nav>
          <Link
            href="/app/settings"
            className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium ${pathname.startsWith("/app/settings") ? "bg-raised text-ink" : "text-faint hover:text-ink"}`}
          >
            <Settings size={18} aria-hidden /> {t("navSettings")}
          </Link>
        </aside>

        <div className="min-w-0">
          <header className="flex items-center justify-between px-4 py-3 lg:hidden">
            <Logo href="/" />
            <Link
              href="/app/settings"
              aria-label={t("navSettings")}
              className="grid h-11 w-11 place-items-center rounded-full text-soft hover:bg-raised"
            >
              <Settings size={19} aria-hidden />
            </Link>
          </header>
          <motion.main
            id="main"
            tabIndex={-1}
            key={pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto max-w-5xl px-4 pb-28 pt-2 sm:px-6 lg:pb-12 lg:pt-8"
          >
            {children}
          </motion.main>
        </div>

        <nav
          aria-label={t("navMain")}
          className="fixed inset-x-0 bottom-0 z-40 flex gap-0.5 border-t border-line bg-panel/95 px-1 pb-[env(safe-area-inset-bottom)] pt-1 backdrop-blur-md lg:hidden"
        >
          {NAV.map((item) => (
            <NavLink key={item.href} item={item} compact />
          ))}
        </nav>
      </div>
    </DayProvider>
  );
}
