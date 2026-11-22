"use client";

import { ChoiceLab } from "@/components/landing/ChoiceLab";
import { Hero } from "@/components/landing/Hero";
import { Features, FinalCta, HowItWorks, LandingFooter } from "@/components/landing/LandingSections";
import { useStore } from "@/lib/store";

export default function Landing() {
  const { household, ready } = useStore();
  const href = ready && household ? "/app" : "/onboarding";

  return (
    <main id="main" tabIndex={-1}>
      <Hero href={href} />
      <ChoiceLab />
      <HowItWorks />
      <Features />
      <FinalCta href={href} />
      <LandingFooter />
    </main>
  );
}
