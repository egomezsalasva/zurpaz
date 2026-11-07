export const DOT_RADIUS = 4.5;
export const SAME_RATE_OVERLAP_PX = 2;

export function scaleRange(
  bounds: { min: number; max: number },
  options?: { clampMax?: number },
): {
  yMin: number;
  yMax: number;
} {
  if (bounds.max <= bounds.min) {
    const pad = Math.max(1, Math.abs(bounds.max) * 0.1);
    const yMax = bounds.max + pad;
    return {
      yMin: Math.max(0, bounds.min - pad),
      yMax:
        options?.clampMax !== undefined
          ? Math.min(options.clampMax, yMax)
          : yMax,
    };
  }
  return { yMin: bounds.min, yMax: bounds.max };
}

export function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

export function yTicks(yMin: number, yMax: number): number[] {
  const steps = 4;
  return Array.from(
    { length: steps + 1 },
    (_, index) => yMin + ((yMax - yMin) * index) / steps,
  );
}

export function formatTick(value: number): string {
  if (Math.abs(value) >= 10 || Math.abs(value) < 0.05) return value.toFixed(0);
  return value.toFixed(1).replace(/\.0$/, "");
}
