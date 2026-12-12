export type Plan = "free" | "pro";

export interface PlanLimits {
  maxLanguages: number;
  /** Translations per chat per day; null means unlimited. */
  dailyTranslations: number | null;
}

export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: { maxLanguages: 2, dailyTranslations: 50 },
  pro: { maxLanguages: 5, dailyTranslations: null },
};

export const DEFAULT_LANGUAGES = ["th", "en"];
