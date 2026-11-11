import { describe, expect, it } from "vitest";
import {
  estimateMonthlyChargeUsd,
  estimateSampleChargeUsd,
  runsPerMonth,
  scheduleLabel,
} from "@/features/shared/schedule/schedule";

describe("scheduleLabel", () => {
  it("labels each cadence", () => {
    expect(scheduleLabel("daily")).toBe("Daily");
    expect(scheduleLabel("weekly")).toBe("Weekly");
    expect(scheduleLabel("biweekly")).toBe("Biweekly");
  });
});

describe("schedule cost estimates", () => {
  it("estimates one sample from prompts × 3 engines × $0.02", () => {
    expect(estimateSampleChargeUsd(0)).toBe(0);
    expect(estimateSampleChargeUsd(1)).toBe(0.06);
    expect(estimateSampleChargeUsd(2)).toBe(0.12);
    expect(estimateSampleChargeUsd(-1)).toBe(0);
  });

  it("uses a 30-day month for cadence multipliers", () => {
    expect(runsPerMonth("daily")).toBe(30);
    expect(runsPerMonth("weekly")).toBeCloseTo(30 / 7);
    expect(runsPerMonth("biweekly")).toBeCloseTo(30 / 14);
  });

  it("estimates monthly charge per cadence", () => {
    // 2 prompts × 3 engines × $0.02 = $0.12 per run
    expect(estimateMonthlyChargeUsd(2, "daily")).toBe(3.6);
    expect(estimateMonthlyChargeUsd(2, "weekly")).toBeCloseTo(0.12 * (30 / 7));
    expect(estimateMonthlyChargeUsd(2, "biweekly")).toBeCloseTo(
      0.12 * (30 / 14),
    );
  });
});
