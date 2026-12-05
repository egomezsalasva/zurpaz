import { eq } from "drizzle-orm";
import type { ScheduleCadence } from "@/features/shared/schedule/schedule";
import { getDb } from "@/lib/db";
import { workspaces } from "@/lib/db/schema";
import { inngest } from "@/lib/inngest/client";
import { VISIBILITY_AUTORUN_WORKSPACE_EVENT } from "@/lib/inngest/functions/visibility-autorun";
import {
  cadenceIntervalMs,
  isScheduleCadence,
} from "@/lib/visibility/visibility-autorun";
import { withWorkspace } from "@/lib/workspace/workspace";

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
    const row = updated[0];
    if (!row) {
      throw new Error("Could not save schedule.");
    }
    try {
      await inngest.send({
        name: VISIBILITY_AUTORUN_WORKSPACE_EVENT,
        data: { workspaceId: workspace.id },
      });
    } catch (error) {
      console.error("visibility schedule saved; autorun kick failed", error);
    }
    return {
      cadence: isScheduleCadence(row.visibilitySchedule)
        ? row.visibilitySchedule
        : cadence,
      lastAt: row.visibilityAutorunLastAt?.toISOString() ?? null,
      nextAt: row.visibilityAutorunNextAt?.toISOString() ?? null,
    };
  });
}

/**
 * After a successful autorun sample, advance from the scheduled slot — not
 * completion time — so hourly cron delay does not drift the daily clock.
 */
export function scheduleAfterAutorun(
  cadence: ScheduleCadence,
  scheduledNextAt: Date | null | undefined,
  now: Date = new Date(),
): { lastAt: Date; nextAt: Date } {
  const interval = cadenceIntervalMs(cadence);
  let next = scheduledNextAt ?? now;
  do {
    next = new Date(next.getTime() + interval);
  } while (next.getTime() <= now.getTime());
  return { lastAt: now, nextAt: next };
}
