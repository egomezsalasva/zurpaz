import type { OpportunitySourceStatuses } from "@/lib/recommendations/sources/opportunity-source-statuses";
import type { OverallRecommendationBoard } from "@/lib/recommendations/overall/fields";
import type { DiscoveredSourcesStore } from "@/lib/recommendations/sources/recommendation-sources";

export type DiscoverEvent =
  | {
      type: "progress";
      progress: {
        message: string;
        step: number;
        total: number;
        hostsFound: number;
      };
    }
  | { type: "done"; store: DiscoveredSourcesStore }
  | { type: "error"; error: string };

export function isBoard(value: unknown): value is OverallRecommendationBoard {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<OverallRecommendationBoard>;
  return typeof record.summary === "string" && Array.isArray(record.tasks);
}

export function isDiscoveredStore(
  value: unknown,
): value is DiscoveredSourcesStore {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<DiscoveredSourcesStore>;
  return (
    typeof record.discoveredAt === "string" && Array.isArray(record.sources)
  );
}

export function isDiscoverEvent(value: unknown): value is DiscoverEvent {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (record.type === "progress") {
    const progress = record.progress;
    if (typeof progress !== "object" || progress === null) return false;
    const row = progress as Record<string, unknown>;
    return (
      typeof row.message === "string" &&
      typeof row.step === "number" &&
      typeof row.total === "number" &&
      typeof row.hostsFound === "number"
    );
  }
  if (record.type === "done") return isDiscoveredStore(record.store);
  if (record.type === "error") return typeof record.error === "string";
  return false;
}

export function isSourceStatusesPayload(
  value: unknown,
): value is { statuses: OpportunitySourceStatuses } {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.statuses !== "object" || record.statuses === null) {
    return false;
  }
  return true;
}

export function readError(payload: unknown): string {
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error;
    }
  }
  return "Could not generate recommendations.";
}
