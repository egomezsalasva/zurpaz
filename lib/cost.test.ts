import { describe, expect, it } from "vitest";
import { PLATFORM_FEE_RATE, chargeUsd, platformFeeUsd } from "@/lib/cost";

describe("platform fee", () => {
  it("is 30%", () => {
    expect(PLATFORM_FEE_RATE).toBe(0.3);
  });

  it("charges cost plus 30% fee", () => {
    expect(platformFeeUsd(1)).toBe(0.3);
    expect(chargeUsd(1)).toBe(1.3);
    expect(chargeUsd(2)).toBe(2.6);
  });
});
