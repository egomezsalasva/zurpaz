import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

export type OnboardingState = {
  completedAt: string | null;
};

const dataDir = path.join(process.cwd(), "data");
const onboardingPath = path.join(dataDir, "onboarding.json");

const EMPTY: OnboardingState = { completedAt: null };

let writeTail: Promise<void> = Promise.resolve();

export async function readOnboarding(): Promise<OnboardingState> {
  await connection();
  try {
    return parseOnboarding(await readFile(onboardingPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
  }
  return { ...EMPTY };
}

export async function isOnboardingComplete(): Promise<boolean> {
  const state = await readOnboarding();
  return Boolean(state.completedAt);
}

/** Where signed-in users should land after auth or from the marketing CTA. */
export async function getPostAuthPath(): Promise<
  "/onboarding" | "/dashboard/visibility"
> {
  return (await isOnboardingComplete())
    ? "/dashboard/visibility"
    : "/onboarding";
}

export async function markOnboardingComplete(): Promise<OnboardingState> {
  const next: OnboardingState = { completedAt: new Date().toISOString() };
  await writeOnboarding(next);
  return next;
}

async function writeOnboarding(state: OnboardingState): Promise<void> {
  const write = writeTail.then(
    async () => {
      await mkdir(dataDir, { recursive: true });
      const temporaryPath = path.join(
        dataDir,
        `.onboarding-${process.pid}-${randomUUID()}.tmp`,
      );
      await writeFile(temporaryPath, `${JSON.stringify(state, null, 2)}\n`);
      try {
        await rename(temporaryPath, onboardingPath);
      } catch (error) {
        await unlink(temporaryPath).catch(() => undefined);
        throw error;
      }
    },
    () => undefined,
  );
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

function parseOnboarding(raw: string): OnboardingState {
  const parsed = JSON.parse(raw) as Partial<OnboardingState>;
  return {
    completedAt:
      typeof parsed.completedAt === "string" && parsed.completedAt.length > 0
        ? parsed.completedAt
        : null,
  };
}

function isMissingFile(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
