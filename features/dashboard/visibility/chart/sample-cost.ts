import { roundUsd } from "@/lib/cost";
import { ENGINES } from "@/lib/runs/run-fields";
import type { SamplePoint } from "@/lib/visibility/visibility";

export function sampleCost(sample: SamplePoint): number | null {
  const points = ENGINES.map((engine) => sample[engine]).filter(
    (point) => point.calls > 0,
  );
  if (points.length === 0) return null;
  // Engines with only failed calls have null cost — treat as $0.
  // Engines with ok answers but missing cost still block the total.
  if (points.some((point) => point.total > 0 && point.costUsd === null)) {
    return null;
  }
  return roundUsd(points.reduce((sum, point) => sum + (point.costUsd ?? 0), 0));
}

export function sampleCostEstimated(sample: SamplePoint): boolean {
  return ENGINES.some(
    (engine) => sample[engine].calls > 0 && sample[engine].costEstimated,
  );
}
