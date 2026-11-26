import { describe, expect, it } from "vitest";
import {
  ESTIMATED_PROVIDER_COST_PER_ENGINE_CALL_USD,
  canAffordSample,
  estimateMonthlyChargeUsd,
  estimateSampleChargeUsd,
  estimatedChargePerEngineCallUsd,
  maxActivePromptsForBalance,
  runsPerMonth,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";
import { PLATFORM_FEE_RATE, chargeUsd } from "@/lib/cost";

describe("scheduleLabel", () => {
  it("labels each cadence", () => {
    expect(scheduleLabel("daily")).toBe("Daily");
    expect(scheduleLabel("weekly")).toBe("Weekly");
    expect(scheduleLabel("biweekly")).toBe("Biweekly");
  });
});

describe("schedule cost estimates", () => {
  const perCall = estimatedChargePerEngineCallUsd();
  const perPrompt = perCall * 3;

  it("links per-engine charge to PLATFORM_FEE_RATE", () => {
    expect(PLATFORM_FEE_RATE).toBe(0.3);
    expect(perCall).toBe(
      chargeUsd(ESTIMATED_PROVIDER_COST_PER_ENGINE_CALL_USD),
    );
  });

  it("estimates one sample from prompts × 3 engines × fee-linked charge", () => {
    expect(estimateSampleChargeUsd(0)).toBe(0);
    expect(estimateSampleChargeUsd(1)).toBe(perPrompt);
    expect(estimateSampleChargeUsd(2)).toBe(perPrompt * 2);
    expect(estimateSampleChargeUsd(-1)).toBe(0);
  });

  it("uses a 30-day month for cadence multipliers", () => {
    expect(runsPerMonth("daily")).toBe(30);
    expect(runsPerMonth("weekly")).toBeCloseTo(30 / 7);
    expect(runsPerMonth("biweekly")).toBeCloseTo(30 / 14);
  });

  it("estimates monthly charge per cadence", () => {
    const sample = perPrompt * 2;
    expect(estimateMonthlyChargeUsd(2, "daily")).toBe(sample * 30);
    expect(estimateMonthlyChargeUsd(2, "weekly")).toBeCloseTo(
      sample * (30 / 7),
    );
    expect(estimateMonthlyChargeUsd(2, "biweekly")).toBeCloseTo(
      sample * (30 / 14),
    );
  });

  it("checks whether balance covers one full sample", () => {
    expect(canAffordSample(perPrompt, 1)).toBe(true);
    expect(canAffordSample(perPrompt - 0.000001, 1)).toBe(false);
    expect(canAffordSample(0, 1)).toBe(false);
    expect(canAffordSample(10, 0)).toBe(true);
  });

  it("caps active prompts by balance for one sample", () => {
    expect(maxActivePromptsForBalance(0)).toBe(0);
    expect(maxActivePromptsForBalance(perPrompt)).toBe(1);
    expect(maxActivePromptsForBalance(perPrompt * 2.9)).toBe(2);
    expect(maxActivePromptsForBalance(10)).toBe(Math.floor(10 / perPrompt));
  });
});
