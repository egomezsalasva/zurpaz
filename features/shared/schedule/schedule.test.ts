import { describe, expect, it } from "vitest";
import { scheduleLabel } from "@/features/shared/schedule/schedule";

describe("scheduleLabel", () => {
  it("labels each cadence", () => {
    expect(scheduleLabel("daily")).toBe("Daily");
    expect(scheduleLabel("weekly")).toBe("Weekly");
    expect(scheduleLabel("biweekly")).toBe("Biweekly");
  });
});
