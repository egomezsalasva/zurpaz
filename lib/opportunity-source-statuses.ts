import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

export type OpportunitySourceStatus = "done" | "closed";

export type OpportunitySourceStatuses = Record<string, OpportunitySourceStatus>;

const dataDir = path.join(process.cwd(), "data");
const storePath = path.join(dataDir, "opportunity-source-statuses.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readOpportunitySourceStatuses(): Promise<OpportunitySourceStatuses> {
  await connection();
  try {
    return parseStore(await readFile(storePath, "utf8"));
  } catch (error) {
    if (isMissingFile(error)) return {};
    throw error;
  }
}

export async function setOpportunitySourceStatus(
  host: string,
  status: OpportunitySourceStatus,
): Promise<OpportunitySourceStatuses> {
  await connection();
  const trimmed = host.trim().toLowerCase();
  if (!trimmed) throw new Error("Host is required.");
  const current = await readOpportunitySourceStatuses();
  const next = { ...current, [trimmed]: status };
  await enqueueWrite(next);
  return next;
}

async function enqueueWrite(store: OpportunitySourceStatuses): Promise<void> {
  const write = writeTail.then(
    () => writeStore(store),
    () => writeStore(store),
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

async function writeStore(store: OpportunitySourceStatuses): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.opportunity-source-statuses-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(store, null, 2)}\n`);
  try {
    await rename(temporaryPath, storePath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function parseStore(raw: string): OpportunitySourceStatuses {
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error("data/opportunity-source-statuses.json must be an object.");
  }
  const result: OpportunitySourceStatuses = {};
  for (const [host, status] of Object.entries(parsed)) {
    if (status === "done" || status === "closed") {
      result[host.toLowerCase()] = status;
    }
  }
  return result;
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
