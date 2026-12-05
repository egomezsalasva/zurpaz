import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import {
  type RecommendationTaskRow,
  recommendationTasks,
  workspaces,
} from "@/lib/db/schema";
import { closeGitlabIssue } from "@/lib/gitlab/gitlab";
import { GITLAB_ENABLED } from "@/lib/gitlab/gitlab-feature";
import type {
  OverallRecommendationBoard,
  OverallRecommendationBoardMeta,
  RecommendationTask,
  TaskCategory,
  TaskStatus,
} from "@/lib/recommendations/overall/fields";
import { TASK_CATEGORIES } from "@/lib/recommendations/overall/fields";
import type { OpportunitySource } from "@/lib/recommendations/sources/recommendation-sources";
import { withWorkspace } from "@/lib/workspace/workspace";

export async function readOverallBoard(): Promise<OverallRecommendationBoard | null> {
  const board = await readStore();
  if (board.tasks.length === 0 && !board.summary.trim()) return null;
  return board;
}

export async function updateOverallTaskStatus(input: {
  id: string;
  status: TaskStatus;
  source?: "local" | "gitlab";
}): Promise<OverallRecommendationBoard> {
  const source = input.source ?? "local";
  const existing = await requireTask(input.id);
  const linkedGitlab = existing.gitlab;
  const now = new Date().toISOString();
  const closedFromGitlab =
    input.status === "open"
      ? false
      : source === "gitlab" &&
        (input.status === "done" || input.status === "closed");

  await updateTaskRow(input.id, {
    status: input.status,
    updatedAt: now,
    closedFromGitlab,
  });
  await touchBoardUpdatedAt(now);

  if (
    GITLAB_ENABLED &&
    source === "local" &&
    linkedGitlab &&
    (input.status === "done" || input.status === "closed")
  ) {
    try {
      await closeGitlabIssue({
        projectId: linkedGitlab.projectId,
        issueIid: linkedGitlab.issueIid,
      });
    } catch {
      // Local status already updated; GitLab close can be retried later.
    }
  }

  return readStore();
}

export async function updateOverallTaskContent(input: {
  id: string;
  title: string;
  why: string;
  action: string;
}): Promise<OverallRecommendationBoard> {
  const title = input.title.trim();
  const why = input.why.trim();
  const action = input.action.trim();
  if (!title || !why || !action) {
    throw new Error("Title, why, and action are required.");
  }

  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, { title, why, action, updatedAt: now });
  await touchBoardUpdatedAt(now);
  return readStore();
}

export async function linkOverallTaskGitlab(input: {
  id: string;
  gitlab: {
    projectId: number;
    issueIid: number;
    webUrl: string;
  };
}): Promise<OverallRecommendationBoard> {
  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, {
    gitlab: {
      projectId: input.gitlab.projectId,
      issueIid: input.gitlab.issueIid,
      webUrl: input.gitlab.webUrl,
    },
    updatedAt: now,
  });
  await touchBoardUpdatedAt(now);
  return readStore();
}

export async function unlinkOverallTaskGitlab(input: {
  id: string;
}): Promise<OverallRecommendationBoard> {
  await requireTask(input.id);
  const now = new Date().toISOString();
  await updateTaskRow(input.id, { gitlab: null, updatedAt: now });
  await touchBoardUpdatedAt(now);
  return readStore();
}

export async function readStore(): Promise<OverallRecommendationBoard> {
  return withWorkspace(async ({ workspace }) => {
    const meta = normalizeBoardMeta(workspace.recommendationBoard);
    const db = getDb();
    const rows = await db
      .select()
      .from(recommendationTasks)
      .where(eq(recommendationTasks.workspaceId, workspace.id))
      .orderBy(asc(recommendationTasks.createdAt));
    return {
      ...meta,
      tasks: rows.map(toRecommendationTask),
    };
  });
}

export async function saveBoardMeta(
  meta: OverallRecommendationBoardMeta,
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db
      .update(workspaces)
      .set({ recommendationBoard: meta })
      .where(eq(workspaces.id, workspace.id));
  });
}

async function touchBoardUpdatedAt(updatedAt: string): Promise<void> {
  const board = await readStore();
  await saveBoardMeta({
    summary: board.summary,
    plan: board.plan,
    updatedAt,
    lastSampleId: board.lastSampleId,
    sourcesPreview: board.sourcesPreview,
  });
}

export async function insertTasks(tasks: RecommendationTask[]): Promise<void> {
  if (tasks.length === 0) return;
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await db.insert(recommendationTasks).values(
      tasks.map((task) => ({
        id: task.id,
        workspaceId: workspace.id,
        title: task.title,
        why: task.why,
        action: task.action,
        priority: task.priority,
        category: task.category,
        status: task.status,
        createdAt: new Date(task.createdAt),
        updatedAt: new Date(task.updatedAt),
        sampleId: task.sampleId,
        gitlab: task.gitlab ?? null,
        closedFromGitlab: task.closedFromGitlab === true,
      })),
    );
  });
}

async function requireTask(id: string): Promise<RecommendationTask> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(recommendationTasks)
      .where(
        and(
          eq(recommendationTasks.id, id),
          eq(recommendationTasks.workspaceId, workspace.id),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new Error("That task was not found.");
    return toRecommendationTask(rows[0]);
  });
}

async function updateTaskRow(
  id: string,
  patch: {
    title?: string;
    why?: string;
    action?: string;
    status?: TaskStatus;
    updatedAt: string;
    gitlab?: RecommendationTask["gitlab"] | null;
    closedFromGitlab?: boolean;
  },
): Promise<void> {
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const values: Record<string, unknown> = {
      updatedAt: new Date(patch.updatedAt),
    };
    if (patch.title !== undefined) values.title = patch.title;
    if (patch.why !== undefined) values.why = patch.why;
    if (patch.action !== undefined) values.action = patch.action;
    if (patch.status !== undefined) values.status = patch.status;
    if (patch.gitlab !== undefined) values.gitlab = patch.gitlab;
    if (patch.closedFromGitlab !== undefined) {
      values.closedFromGitlab = patch.closedFromGitlab;
    }
    const updated = await db
      .update(recommendationTasks)
      .set(values)
      .where(
        and(
          eq(recommendationTasks.id, id),
          eq(recommendationTasks.workspaceId, workspace.id),
        ),
      )
      .returning({ id: recommendationTasks.id });
    if (!updated[0]) throw new Error("That task was not found.");
  });
}

function toRecommendationTask(row: RecommendationTaskRow): RecommendationTask {
  const status =
    row.status === "open" || row.status === "done" || row.status === "closed"
      ? row.status
      : "open";
  const priority =
    row.priority === "high" ||
    row.priority === "medium" ||
    row.priority === "low"
      ? row.priority
      : "medium";
  const category = (TASK_CATEGORIES as readonly string[]).includes(row.category)
    ? (row.category as TaskCategory)
    : "content";
  return {
    id: row.id,
    title: row.title,
    why: row.why,
    action: row.action,
    priority,
    category,
    status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    sampleId: row.sampleId,
    ...(row.gitlab ? { gitlab: row.gitlab } : {}),
    ...(row.closedFromGitlab ? { closedFromGitlab: true } : {}),
  };
}

function normalizeBoardMeta(value: unknown): OverallRecommendationBoardMeta {
  if (typeof value !== "object" || value === null) {
    return emptyBoardMeta();
  }
  const record = value as Record<string, unknown>;
  const summary = typeof record.summary === "string" ? record.summary : "";
  const plan =
    typeof record.plan === "string" && record.plan.trim()
      ? record.plan
      : summary;
  const sourcesPreview = Array.isArray(record.sourcesPreview)
    ? record.sourcesPreview
        .map(readSource)
        .filter((row): row is OpportunitySource => row !== null)
    : [];
  return {
    summary,
    plan,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : "",
    lastSampleId:
      typeof record.lastSampleId === "string" ? record.lastSampleId : "",
    sourcesPreview,
  };
}

function emptyBoardMeta(): OverallRecommendationBoardMeta {
  return {
    summary: "",
    plan: "",
    updatedAt: "",
    lastSampleId: "",
    sourcesPreview: [],
  };
}

function readSource(value: unknown): OpportunitySource | null {
  if (typeof value !== "object" || value === null) return null;
  const row = value as Record<string, unknown>;
  if (
    typeof row.host !== "string" ||
    typeof row.competitorMentions !== "number" ||
    typeof row.brandMentions !== "number" ||
    typeof row.brandDomainHits !== "number" ||
    typeof row.exampleTitle !== "string" ||
    typeof row.exampleUrl !== "string"
  ) {
    return null;
  }
  const competitors = Array.isArray(row.competitors)
    ? row.competitors.filter((name): name is string => typeof name === "string")
    : [];
  const origins = Array.isArray(row.origins)
    ? row.origins.filter(
        (origin): origin is "run" | "search" =>
          origin === "run" || origin === "search",
      )
    : (["run"] as const);
  return {
    host: row.host,
    competitorMentions: row.competitorMentions,
    competitors,
    brandMentions: row.brandMentions,
    brandDomainHits: row.brandDomainHits,
    exampleTitle: row.exampleTitle,
    exampleUrl: row.exampleUrl,
    origins: origins.length > 0 ? [...origins] : ["run"],
    contactEmail:
      typeof row.contactEmail === "string" ? row.contactEmail : null,
    contactFormUrl:
      typeof row.contactFormUrl === "string" ? row.contactFormUrl : null,
    contacts: readOpportunityContacts(row.contacts),
  };
}

function readOpportunityContacts(
  value: unknown,
): OpportunitySource["contacts"] {
  if (!Array.isArray(value)) return [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const contact = item as Record<string, unknown>;
    if (
      typeof contact.name !== "string" ||
      typeof contact.role !== "string" ||
      typeof contact.profileUrl !== "string"
    ) {
      continue;
    }
    const source: OpportunitySource["contacts"][number]["source"] =
      contact.source === "site" ||
      contact.source === "linkedin" ||
      contact.source === "search"
        ? contact.source
        : "search";
    return [
      {
        name: contact.name,
        role: contact.role,
        profileUrl: contact.profileUrl,
        source,
      },
    ];
  }
  return [];
}
