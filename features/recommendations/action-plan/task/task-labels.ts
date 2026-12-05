import reco from "@/features/recommendations/recommendations.module.css";
import type { TaskCategory } from "@/lib/recommendations/overall-recommendation-fields";

export const CATEGORY_LABEL: Record<TaskCategory, string> = {
  web: "Web",
  docs: "Docs",
  content: "Content",
  listings: "Listings",
  prompts: "Prompts",
};

export function categoryLabel(category: TaskCategory | undefined): string {
  if (category && category in CATEGORY_LABEL) {
    return CATEGORY_LABEL[category];
  }
  return "Web";
}

export function priorityClass(priority: "high" | "medium" | "low"): string {
  if (priority === "high") return reco.recoPriorityHigh;
  if (priority === "low") return reco.recoPriorityLow;
  return reco.recoPriorityMedium;
}
