import { and, asc, eq } from "drizzle-orm";
import { platformFeeUsd } from "@/lib/cost";
import { getDb } from "@/lib/db";
import { type RunRow, runs } from "@/lib/db/schema";
import { isLanguage } from "@/lib/prompts/prompt-fields";
import {
  type Citation,
  type CostSource,
  isEngine,
  type PotentialCompetitorsCache,
  type Run,
} from "@/lib/runs/run-fields";
import { withWorkspace } from "@/lib/workspace/workspace";

export async function readRuns(): Promise<Run[]> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(runs)
      .where(eq(runs.workspaceId, workspace.id))
      .orderBy(asc(runs.createdAt));
    return rows.map(toRun);
  });
}

export async function appendRun(run: Run): Promise<void> {
  const parsed = normalizeRun(run);
  await withWorkspace(async ({ workspace }) => {
    const db = getDb();
    await insertRunRow(db, workspace.id, parsed);
  });
}

async function insertRunRow(
  db: ReturnType<typeof getDb>,
  workspaceId: string,
  parsed: Run,
): Promise<void> {
  await db.insert(runs).values({
    id: parsed.id,
    workspaceId,
    promptId: parsed.promptId,
    promptText: parsed.promptText,
    country: parsed.country,
    language: parsed.language,
    engine: parsed.engine,
    status: parsed.status,
    answer: parsed.answer,
    citations: parsed.citations,
    mentioned: parsed.mentioned,
    searched: parsed.searched,
    model: parsed.model,
    createdAt: new Date(parsed.createdAt),
    error: parsed.error,
    costUsd: parsed.costUsd === null ? null : parsed.costUsd.toFixed(6),
    costSource: parsed.costSource,
    feeUsd: parsed.feeUsd === null ? null : parsed.feeUsd.toFixed(6),
    sampleId: parsed.sampleId,
    potentialCompetitors: parsed.potentialCompetitors,
  });
}

export async function saveRunPotentialCompetitors(
  runId: string,
  cache: PotentialCompetitorsCache,
): Promise<PotentialCompetitorsCache> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const updated = await db
      .update(runs)
      .set({ potentialCompetitors: cache })
      .where(and(eq(runs.id, runId), eq(runs.workspaceId, workspace.id)))
      .returning();
    const row = updated[0];
    if (!row) throw new Error("That run was not found.");
    return parsePotentialCompetitors(row.potentialCompetitors) ?? cache;
  });
}

export async function readWorkspaceRun(runId: string): Promise<Run | null> {
  return withWorkspace(async ({ workspace }) => {
    const db = getDb();
    const rows = await db
      .select()
      .from(runs)
      .where(eq(runs.id, runId))
      .limit(1);
    const row = rows[0];
    if (!row || row.workspaceId !== workspace.id) return null;
    return toRun(row);
  });
}

function toRun(row: RunRow): Run {
  return normalizeRun({
    id: row.id,
    promptId: row.promptId,
    promptText: row.promptText,
    country: row.country,
    language: row.language,
    engine: row.engine,
    status: row.status,
    answer: row.answer,
    citations: row.citations,
    mentioned: row.mentioned,
    searched: row.searched,
    model: row.model,
    createdAt: row.createdAt.toISOString(),
    error: row.error,
    costUsd: row.costUsd === null ? null : Number(row.costUsd),
    costSource: row.costSource,
    feeUsd: row.feeUsd === null ? null : Number(row.feeUsd),
    sampleId: row.sampleId,
    potentialCompetitors: row.potentialCompetitors,
  });
}

function normalizeRun(value: unknown): Run {
  if (!isRecord(value)) throw new Error("A stored run is not an object.");
  const engine = value.engine;
  const language = value.language;
  const status = value.status;
  if (typeof engine !== "string" || !isEngine(engine)) {
    throw new Error("A stored run has an unknown engine.");
  }
  if (typeof language !== "string" || !isLanguage(language)) {
    throw new Error("A stored run has an unknown language.");
  }
  if (status !== "ok" && status !== "failed") {
    throw new Error("A stored run has an unknown status.");
  }
  const createdAt = requireString(value.createdAt, "createdAt");
  if (Number.isNaN(Date.parse(createdAt))) {
    throw new Error("A stored run has an invalid time.");
  }
  return {
    id: requireString(value.id, "id"),
    promptId: requireString(value.promptId, "promptId"),
    promptText: requireString(value.promptText, "promptText"),
    country: requireString(value.country, "country"),
    language,
    engine,
    status,
    answer: requireString(value.answer, "answer"),
    citations: parseCitations(value.citations),
    mentioned: requireBoolean(value.mentioned, "mentioned"),
    searched: requireBoolean(value.searched, "searched"),
    model: requireString(value.model, "model"),
    createdAt,
    error: requireString(value.error, "error"),
    costUsd: parseCost(value.costUsd),
    costSource: parseCostSource(value.costSource, value.costUsd),
    feeUsd: parseFee(value.feeUsd, value.costUsd),
    sampleId: parseSampleId(value.sampleId),
    potentialCompetitors: parsePotentialCompetitors(value.potentialCompetitors),
  };
}

function parsePotentialCompetitors(
  value: unknown,
): PotentialCompetitorsCache | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) {
    throw new Error("A stored run has invalid potential competitors.");
  }
  if (typeof value.knownKey !== "string") {
    throw new Error("A stored run has invalid potential competitors.");
  }
  if (
    !Array.isArray(value.names) ||
    value.names.some((item) => typeof item !== "string")
  ) {
    throw new Error("A stored run has invalid potential competitors.");
  }
  return {
    knownKey: value.knownKey,
    names: value.names,
  };
}

function parseSampleId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value === "string") return value;
  throw new Error("A stored run has an invalid sample.");
}

function parseCitations(value: unknown): Citation[] {
  if (!Array.isArray(value)) {
    throw new Error("A stored run is missing citations.");
  }
  return value.map((entry) => {
    if (!isRecord(entry))
      throw new Error("A stored citation is not an object.");
    return {
      url: requireString(entry.url, "url"),
      title: requireString(entry.title, "title"),
    };
  });
}

function parseCost(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  throw new Error("A stored run has an invalid cost.");
}

function parseCostSource(value: unknown, costUsd: unknown): CostSource | null {
  if (value === "billed" || value === "estimated") return value;
  if (value === undefined || value === null) {
    if (
      typeof costUsd === "number" &&
      Number.isFinite(costUsd) &&
      costUsd >= 0
    ) {
      return "estimated";
    }
    return null;
  }
  throw new Error("A stored run has an invalid cost source.");
}

function parseFee(value: unknown, costUsd: unknown): number | null {
  if (value === undefined) {
    if (
      typeof costUsd === "number" &&
      Number.isFinite(costUsd) &&
      costUsd >= 0
    ) {
      return platformFeeUsd(costUsd);
    }
    return null;
  }
  if (value === null) return null;
  if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
    return value;
  }
  throw new Error("A stored run has an invalid fee.");
}

function requireString(value: unknown, field: string): string {
  if (typeof value !== "string") {
    throw new Error(`A stored run is missing ${field}.`);
  }
  return value;
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new Error(`A stored run is missing ${field}.`);
  }
  return value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
