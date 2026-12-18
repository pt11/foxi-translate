/**
 * LINE's Reply API allowance in Thailand from 1 February 2027: 25,000 messages a month free per
 * Official Account; above that, the ฿5,000-a-month Unlimited plan through a LINE agency.
 */
export const REPLY_ALLOWANCE = 25000;

export interface QuotaStatus {
  used: number;
  allowance: number;
  /** Share used, in whole percent. */
  pct: number;
  /** Where the month ends at today's pace. */
  projected: number;
  level: "ok" | "warn" | "over";
}

/** This month's use against the allowance. `today` is "YYYY-MM-DD" (Thailand time). */
export function quotaStatus(used: number, allowance: number, today: string): QuotaStatus {
  const [y, m, d] = today.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const level = used > allowance ? "over" : used >= allowance * 0.8 ? "warn" : "ok";
  return { used, allowance, pct: Math.round((used / allowance) * 100), projected: Math.round((used / d) * daysInMonth), level };
}
