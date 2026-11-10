import { eq } from "drizzle-orm";
import type { ScheduleCadence } from "@/features/shared/schedule/schedule";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { isScheduleCadence, nextAutorunAt } from "@/lib/visibility-autorun";
import { withWorkspace } from "@/lib/workspace";

export type VisibilityScheduleState = {
  cadence: ScheduleCadence;
  lastAt: string | null;
  nextAt: string | null;
};

export async function readVisibilitySchedule(): Promise<VisibilityScheduleState> {
  return withWorkspace(async ({ workspace }) => {
    return {
      cadence: isScheduleCadence(workspace.visibilitySchedule)
        ? workspace.visibilitySchedule
        : "daily",
      lastAt: workspace.visibilityAutorunLastAt?.toISOString() ?? null,
      nextAt: workspace.visibilityAutorunNextAt?.toISOString() ?? null,
    };
  });
}

export async function updateVisibilitySchedule(
  cadence: ScheduleCadence,
): Promise<VisibilityScheduleState> {
  return withWorkspace(async ({ workspace }) => {
    const now = new Date();
    // Due on the next cron tick so a cadence change takes effect soon.
    const nextAt = now;
    const db = getDb();
    const updated = await db
      .update(workspaces)
      .set({
        visibilitySchedule: cadence,
        visibilityAutorunNextAt: nextAt,
      })
      .where(eq(workspaces.id, workspace.id))
      .returning();
    const row = updated[0]!;
    return {
      cadence: isScheduleCadence(row.visibilitySchedule)
        ? row.visibilitySchedule
        : cadence,
      lastAt: row.visibilityAutorunLastAt?.toISOString() ?? null,
      nextAt: row.visibilityAutorunNextAt?.toISOString() ?? null,
    };
  });
}

/** After a successful autorun sample, advance the schedule. */
export function scheduleAfterAutorun(
  cadence: ScheduleCadence,
  now: Date = new Date(),
): { lastAt: Date; nextAt: Date } {
  return {
    lastAt: now,
    nextAt: nextAutorunAt(cadence, now),
  };
}
