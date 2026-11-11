import { roundUsd } from "@/lib/cost";
import { ENGINES } from "@/lib/run-fields";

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

/** Approximate charged cost (provider + fee) for one prompt×engine call. */
export const ESTIMATED_CHARGE_PER_ENGINE_CALL_USD = 0.02;

const DAYS_PER_MONTH = 30;

export function scheduleLabel(cadence: ScheduleCadence): string {
  if (cadence === "weekly") return "Weekly";
  if (cadence === "biweekly") return "Biweekly";
  return "Daily";
}

export function estimateSampleChargeUsd(activePromptCount: number): number {
  const prompts = Math.max(0, Math.floor(activePromptCount));
  return roundUsd(
    prompts * ENGINES.length * ESTIMATED_CHARGE_PER_ENGINE_CALL_USD,
  );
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
