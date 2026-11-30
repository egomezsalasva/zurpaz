import { describe, expect, it } from "vitest";
import { rethrowNeonQuota } from "@/lib/neon-quota";

describe("rethrowNeonQuota", () => {
  it("labels Neon plan quota under Failed query", () => {
    const root = new Error(
      "Your account or project has exceeded the quota. Upgrade your plan to increase limits.",
    );
    const wrapped = new Error('Failed query: select "id" from "workspaces"', {
      cause: root,
    });
    expect(() => rethrowNeonQuota(wrapped)).toThrow(
      /^Neon: project quota exceeded/,
    );
  });

  it("passes other errors through", () => {
    const error = new Error("Failed query: syntax error");
    expect(() => rethrowNeonQuota(error)).toThrow(error);
  });
});
