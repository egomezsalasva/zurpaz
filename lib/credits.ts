import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";
import { roundUsd } from "@/lib/cost";
import { type Credits, DEFAULT_CREDITS } from "@/lib/credit-fields";

export type { Credits } from "@/lib/credit-fields";

const dataDir = path.join(process.cwd(), "data");
const creditsPath = path.join(dataDir, "credits.json");

let writeTail: Promise<void> = Promise.resolve();

export async function readCredits(): Promise<Credits> {
  await connection();
  try {
    return parseCredits(await readFile(creditsPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  await writeCredits(DEFAULT_CREDITS);
  return { ...DEFAULT_CREDITS };
}

export async function debitCredits(amountUsd: number): Promise<Credits> {
  if (!Number.isFinite(amountUsd) || amountUsd < 0) {
    throw new Error("Debit amount must be a non-negative number.");
  }
  const amount = roundUsd(amountUsd);
  return updateCredits((credits) => {
    credits.balanceUsd = roundUsd(credits.balanceUsd - amount);
  });
}

async function updateCredits(
  change: (credits: Credits) => void,
): Promise<Credits> {
  let next: Credits = { ...DEFAULT_CREDITS };
  const write = writeTail.then(
    async () => {
      next = await readStoredCredits();
      change(next);
      await writeCredits(next);
    },
    async () => {
      next = await readStoredCredits();
      change(next);
      await writeCredits(next);
    },
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
  return next;
}

async function readStoredCredits(): Promise<Credits> {
  try {
    return parseCredits(await readFile(creditsPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return { ...DEFAULT_CREDITS };
  }
}

async function writeCredits(credits: Credits): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.credits-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(credits, null, 2)}\n`);
  try {
    await rename(temporaryPath, creditsPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

function parseCredits(raw: string): Credits {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) {
    throw new Error("data/credits.json must be an object.");
  }
  return {
    balanceUsd: requireMoney(parsed.balanceUsd, "balanceUsd"),
    startingBalanceUsd: requireMoney(
      parsed.startingBalanceUsd,
      "startingBalanceUsd",
    ),
  };
}

function requireMoney(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`data/credits.json is missing ${field}.`);
  }
  return roundUsd(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
