import type { Engine } from "@/lib/runs/run-fields";

export type CallUsage = {
  inputTokens: number;
  cachedTokens: number;
  outputTokens: number;
  searchCalls: number;
};

const MILLION = 1_000_000;
const OPENAI_LONG_CONTEXT = 272_000;

/** Rate-table estimate used only when the provider does not return a billed total. */
export function estimateCostUsd(engine: Engine, usage: CallUsage): number {
  const cached = Math.min(usage.cachedTokens, usage.inputTokens);
  const fresh = usage.inputTokens - cached;
  if (engine === "chatgpt") return openAICost(usage, fresh, cached);
  if (engine === "gemini") return geminiCost(usage, fresh, cached);
  return roundUsd(
    fresh * (0.25 / MILLION) +
      cached * (0.0625 / MILLION) +
      usage.outputTokens * (2.5 / MILLION) +
      usage.searchCalls * 0.0025,
  );
}

export function roundUsd(value: number): number {
  return Math.round(value * MILLION) / MILLION;
}

export const PLATFORM_FEE_RATE = 0.3;

export function platformFeeUsd(costUsd: number): number {
  return roundUsd(costUsd * PLATFORM_FEE_RATE);
}

export function chargeUsd(costUsd: number): number {
  return roundUsd(costUsd + platformFeeUsd(costUsd));
}

export function formatCost(
  costUsd: number | null,
  options?: { estimated?: boolean },
): string {
  if (costUsd === null) return "Cost not recorded";
  const amount =
    costUsd === 0 || costUsd >= 0.01
      ? `$${costUsd.toFixed(2)}`
      : `$${costUsd.toFixed(4)}`;
  return options?.estimated ? `≈${amount}` : amount;
}

/** Rounded-up whole-dollar estimate for planning UI (no .00). */
export function formatApproxWholeUsd(costUsd: number): string {
  const whole = Math.max(1, Math.ceil(costUsd));
  return `≈$${whole}`;
}

export function formatCredit(balanceUsd: number): string {
  if (balanceUsd === 0 || Math.abs(balanceUsd) >= 0.01) {
    return `$${balanceUsd.toFixed(2)}`;
  }
  return `$${balanceUsd.toFixed(4)}`;
}

function geminiCost(usage: CallUsage, fresh: number, cached: number): number {
  return roundUsd(
    fresh * (0.75 / MILLION) +
      cached * (0.075 / MILLION) +
      usage.outputTokens * (3.75 / MILLION) +
      usage.searchCalls * 0.014,
  );
}

function openAICost(usage: CallUsage, fresh: number, cached: number): number {
  const long = usage.inputTokens > OPENAI_LONG_CONTEXT;
  const inputRate = (long ? 0.4 : 0.2) / MILLION;
  const cachedRate = (long ? 0.04 : 0.02) / MILLION;
  const outputRate = (long ? 1.8 : 1.2) / MILLION;
  return roundUsd(
    fresh * inputRate +
      cached * cachedRate +
      usage.outputTokens * outputRate +
      usage.searchCalls * 0.01,
  );
}
