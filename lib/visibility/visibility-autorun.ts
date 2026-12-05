import type { ScheduleCadence } from "@/features/shared/schedule/schedule";

const DAY_MS = 24 * 60 * 60 * 1000;

export function isScheduleCadence(value: unknown): value is ScheduleCadence {
  return value === "daily" || value === "weekly" || value === "biweekly";
}

export function cadenceIntervalMs(cadence: ScheduleCadence): number {
  if (cadence === "weekly") return 7 * DAY_MS;
  if (cadence === "biweekly") return 14 * DAY_MS;
  return DAY_MS;
}

/** Next autorun time after `from` for the given cadence (UTC). */
export function nextAutorunAt(
  cadence: ScheduleCadence,
  from: Date = new Date(),
): Date {
  return new Date(from.getTime() + cadenceIntervalMs(cadence));
}

export function isAutorunDue(
  nextAt: Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!nextAt) return true;
  return nextAt.getTime() <= now.getTime();
}

/** Due by next_at, never-succeeded, or overdue vs last successful sample. */
export function isWorkspaceAutorunDue(
  workspace: {
    visibilityAutorunNextAt: Date | null | undefined;
    visibilityAutorunLastAt: Date | null | undefined;
    visibilitySchedule: unknown;
  },
  now: Date = new Date(),
): boolean {
  if (isAutorunDue(workspace.visibilityAutorunNextAt, now)) return true;
  if (workspace.visibilityAutorunLastAt == null) return true;
  const cadence = isScheduleCadence(workspace.visibilitySchedule)
    ? workspace.visibilitySchedule
    : "daily";
  return (
    workspace.visibilityAutorunLastAt.getTime() + cadenceIntervalMs(cadence) <=
    now.getTime()
  );
}
