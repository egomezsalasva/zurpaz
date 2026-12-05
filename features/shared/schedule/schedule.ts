import { chargeUsd, roundUsd } from "@/lib/cost";
import { ENGINES } from "@/lib/runs/run-fields";

export type ScheduleCadence = "daily" | "weekly" | "biweekly";

export const SCHEDULE_OPTIONS: {
  value: ScheduleCadence;
  label: string;
  hint: string;
}[] = [
  { value: "daily", label: "Daily", hint: "Once every day" },
  { value: "weekly", label: "Weekly", hint: "Once every week" },
  { value: "biweekly", label: "Biweekly", hint: "Once every two weeks" },
];

/**
 * Typical provider cost for one prompt×engine call (before platform fee).
 * Kept so planning charge tracks PLATFORM_FEE_RATE via chargeUsd.
 * (Previously $0.02 all-in at 10% fee ⇒ provider ≈ 0.02 / 1.1.)
 */
export const ESTIMATED_PROVIDER_COST_PER_ENGINE_CALL_USD = roundUsd(0.02 / 1.1);

const DAYS_PER_MONTH = 30;

export function scheduleLabel(cadence: ScheduleCadence): string {
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Biweekly";
  return "Daily";
}

/** Approximate charged cost (provider + current platform fee) per prompt×engine. */
export function estimatedChargePerEngineCallUsd(): number {
  return chargeUsd(ESTIMATED_PROVIDER_COST_PER_ENGINE_CALL_USD);
}

export function estimateSampleChargeUsd(activePromptCount: number): number {
  const prompts = Math.max(0, Math.floor(activePromptCount));
  return roundUsd(prompts * ENGINES.length * estimatedChargePerEngineCallUsd());
}

export function canAffordSample(
  balanceUsd: number,
  activePromptCount: number,
): boolean {
  const balance = roundUsd(balanceUsd);
  if (!Number.isFinite(balance) || balance <= 0) return false;
  return balance >= estimateSampleChargeUsd(activePromptCount);
}

export function maxActivePromptsForBalance(balanceUsd: number): number {
  const perPrompt = roundUsd(
    ENGINES.length * estimatedChargePerEngineCallUsd(),
  );
  const balance = roundUsd(balanceUsd);
  if (!Number.isFinite(balance) || perPrompt <= 0 || balance < perPrompt) {
    return 0;
  }
  return Math.floor(balance / perPrompt);
}

export function runsPerMonth(cadence: ScheduleCadence): number {
  if (cadence === "weekly") return DAYS_PER_MONTH / 7;
  if (cadence === "biweekly") return DAYS_PER_MONTH / 14;
  return DAYS_PER_MONTH;
}

export function estimateMonthlyChargeUsd(
  activePromptCount: number,
  cadence: ScheduleCadence,
): number {
  return roundUsd(
    estimateSampleChargeUsd(activePromptCount) * runsPerMonth(cadence),
  );
}
