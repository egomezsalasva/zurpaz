import { describe, expect, it } from "vitest";
import {
  cadenceIntervalMs,
  isAutorunDue,
  isScheduleCadence,
  isWorkspaceAutorunDue,
  nextAutorunAt,
} from "@/lib/visibility/visibility-autorun";

describe("visibility-autorun", () => {
  it("accepts known cadences", () => {
    expect(isScheduleCadence("daily")).toBe(true);
    expect(isScheduleCadence("weekly")).toBe(true);
    expect(isScheduleCadence("biweekly")).toBe(true);
    expect(isScheduleCadence("hourly")).toBe(false);
  });

  it("computes intervals", () => {
    expect(cadenceIntervalMs("daily")).toBe(24 * 60 * 60 * 1000);
    expect(cadenceIntervalMs("weekly")).toBe(7 * 24 * 60 * 60 * 1000);
    expect(cadenceIntervalMs("biweekly")).toBe(14 * 24 * 60 * 60 * 1000);
  });

  it("advances nextAutorunAt by the cadence", () => {
    const from = new Date("2026-11-10T12:00:00.000Z");
    expect(nextAutorunAt("daily", from).toISOString()).toBe(
      "2026-11-11T12:00:00.000Z",
    );
    expect(nextAutorunAt("weekly", from).toISOString()).toBe(
      "2026-11-17T12:00:00.000Z",
    );
  });

  it("treats missing nextAt as due", () => {
    const now = new Date("2026-11-10T12:00:00.000Z");
    expect(isAutorunDue(null, now)).toBe(true);
    expect(isAutorunDue(undefined, now)).toBe(true);
    expect(isAutorunDue(new Date("2026-11-10T11:00:00.000Z"), now)).toBe(true);
    expect(isAutorunDue(new Date("2026-11-10T13:00:00.000Z"), now)).toBe(false);
  });

  it("heals overdue workspaces when nextAt was wrongly pushed forward", () => {
    const now = new Date("2026-11-11T12:00:00.000Z");
    expect(
      isWorkspaceAutorunDue(
        {
          visibilitySchedule: "daily",
          visibilityAutorunNextAt: new Date("2026-11-12T12:00:00.000Z"),
          visibilityAutorunLastAt: new Date("2026-11-10T12:00:00.000Z"),
        },
        now,
      ),
    ).toBe(true);
    expect(
      isWorkspaceAutorunDue(
        {
          visibilitySchedule: "daily",
          visibilityAutorunNextAt: new Date("2026-11-12T12:00:00.000Z"),
          visibilityAutorunLastAt: new Date("2026-11-11T11:00:00.000Z"),
        },
        now,
      ),
    ).toBe(false);
  });
});
