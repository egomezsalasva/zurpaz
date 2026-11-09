import type { OpportunitySource } from "@/lib/recommendation-sources";

export type TaskStatus = "open" | "done" | "closed";
export type TaskPriority = "high" | "medium" | "low";
export type TaskCategory = "web" | "docs" | "content" | "listings" | "prompts";

export const TASK_CATEGORIES = [
  "web",
  "docs",
  "content",
  "listings",
  "prompts",
] as const;

export type TaskGitlabLink = {
  projectId: number;
  issueIid: number;
  webUrl: string;
};

export type RecommendationTask = {
  id: string;
  title: string;
  why: string;
  action: string;
  priority: TaskPriority;
  category: TaskCategory;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  sampleId: string;
  gitlab?: TaskGitlabLink;
  /** Set when status became done/closed via GitLab sync. */
  closedFromGitlab?: boolean;
};

export type OverallRecommendationBoardMeta = {
  summary: string;
  /** Longer narrative explaining strategy and why the open tasks were chosen. */
  plan: string;
  updatedAt: string;
  lastSampleId: string;
  sourcesPreview: OpportunitySource[];
};

export type OverallRecommendationBoard = OverallRecommendationBoardMeta & {
  tasks: RecommendationTask[];
};

/** @deprecated Prefer OverallRecommendationBoard */
export type OverallRecommendationPlan = OverallRecommendationBoard;
