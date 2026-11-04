import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { isLanguage } from "@/lib/prompt-fields";
import { platformFeeUsd } from "@/lib/cost";
import {
  type Citation,
  type CostSource,
  isEngine,
  type Run,
} from "@/lib/run-fields";

const dataDir = path.join(process.cwd(), "data");
const runsPath = path.join(dataDir, "runs.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readRuns(): Promise<Run[]> {
  await connection();
  return readStoredRuns();
}

export async function appendRun(run: Run): Promise<void> {
  const write = writeTail.then(
    () => writeRun(run),
    () => writeRun(run),
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeRun(run: Run): Promise<void> {
  const runs = await readStoredRuns();
  runs.push(run);
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.runs-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(runs, null, 2)}\n`);
  try {
    await rename(temporaryPath, runsPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

async function readStoredRuns(): Promise<Run[]> {
  try {
    return parseRuns(await readFile(runsPath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return [];
    throw error;
  }
}

function parseRuns(raw: string): Run[] {
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error("data/runs.json must be an array.");
  }
  return parsed.map(parseRun);
}

function parseRun(value: unknown): Run {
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
    // Legacy rows: if a cost exists, treat it as estimated.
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

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
