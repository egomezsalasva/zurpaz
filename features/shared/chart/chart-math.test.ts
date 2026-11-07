import { describe, expect, it } from "vitest";
import {
  formatTick,
  lerp,
  scaleRange,
  yTicks,
} from "@/features/shared/chart/chart-math";

describe("scaleRange", () => {
  it("returns bounds when min and max differ", () => {
    expect(scaleRange({ min: 10, max: 40 })).toEqual({ yMin: 10, yMax: 40 });
  });

  it("pads equal bounds and keeps yMin at or above 0", () => {
    expect(scaleRange({ min: 0, max: 0 })).toEqual({ yMin: 0, yMax: 1 });
  });

  it("clamps padded yMax when clampMax is set", () => {
    expect(scaleRange({ min: 100, max: 100 }, { clampMax: 100 })).toEqual({
      yMin: 90,
      yMax: 100,
    });
  });
});

describe("lerp", () => {
  it("interpolates between values", () => {
    expect(lerp(0, 100, 0.14)).toBeCloseTo(14);
    expect(lerp(10, 20, 0)).toBe(10);
    expect(lerp(10, 20, 1)).toBe(20);
  });
});

describe("yTicks", () => {
  it("returns 5 evenly spaced ticks", () => {
    expect(yTicks(0, 100)).toEqual([0, 25, 50, 75, 100]);
  });
});

describe("formatTick", () => {
  it("formats large values as integers", () => {
    expect(formatTick(25)).toBe("25");
    expect(formatTick(0)).toBe("0");
  });

  it("keeps one decimal for small values", () => {
    expect(formatTick(2.5)).toBe("2.5");
    expect(formatTick(2.0)).toBe("2");
  });
});
