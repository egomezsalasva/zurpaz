import { describe, expect, it } from "vitest";
import { scheduleAfterAutorun } from "@/lib/visibility/visibility-schedule";

describe("scheduleAfterAutorun", () => {
  it("advances from the scheduled slot when on time", () => {
    const scheduled = new Date("2026-11-10T07:00:00.000Z");
    const now = new Date("2026-11-10T07:05:00.000Z");
    const { lastAt, nextAt } = scheduleAfterAutorun("daily", scheduled, now);
    expect(lastAt.toISOString()).toBe("2026-11-10T07:05:00.000Z");
    expect(nextAt.toISOString()).toBe("2026-11-11T07:00:00.000Z");
  });

  it("does not bake hourly cron delay into the next slot", () => {
    // Aimed Mon 07:00, actually ran Tue 08:00 → stay on 07:00 clock.
    const scheduled = new Date("2026-11-10T07:00:00.000Z");
    const now = new Date("2026-11-11T08:00:00.000Z");
    const { nextAt } = scheduleAfterAutorun("daily", scheduled, now);
    expect(nextAt.toISOString()).toBe("2026-11-12T07:00:00.000Z");
  });

  it("skips multiple missed days without drifting the clock", () => {
    const scheduled = new Date("2026-11-10T07:00:00.000Z");
    const now = new Date("2026-11-13T09:30:00.000Z");
    const { nextAt } = scheduleAfterAutorun("daily", scheduled, now);
    expect(nextAt.toISOString()).toBe("2026-11-14T07:00:00.000Z");
  });

  it("falls back to now when no scheduled slot exists", () => {
    const now = new Date("2026-11-10T07:00:00.000Z");
    const { nextAt } = scheduleAfterAutorun("daily", null, now);
    expect(nextAt.toISOString()).toBe("2026-11-11T07:00:00.000Z");
  });
});
