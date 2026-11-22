import type { Household } from "@/lib/types";

export interface StepProps {
  draft: Household;
  set: <K extends keyof Household>(key: K, value: Household[K]) => void;
}
