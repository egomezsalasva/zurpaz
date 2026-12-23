import { describe, expect, it } from "vitest";
import {
  AI_ROBOTS_AGENTS,
  auditAiRobotsAllow,
  parseRobotsGroups,
} from "@/lib/site-audit-robots";

describe("parseRobotsGroups", () => {
  it("groups consecutive User-agent lines until Allow/Disallow", () => {
    const groups = parseRobotsGroups(`
User-agent: GPTBot
User-agent: ClaudeBot
Allow: /

User-agent: *
Disallow: /private
`);
    expect(groups).toEqual([
      { agents: ["GPTBot", "ClaudeBot"], allows: ["/"], closed: true },
      { agents: ["*"], allows: [], closed: true },
    ]);
  });

  it("starts a new group after a closed one", () => {
    const groups = parseRobotsGroups(`
User-agent: GPTBot
Allow: /docs
User-agent: GPTBot
Disallow: /
`);
    expect(groups).toHaveLength(2);
    expect(groups[0]?.allows).toEqual(["/docs"]);
    expect(groups[1]?.allows).toEqual([]);
  });
});

describe("auditAiRobotsAllow", () => {
  it("marks agents active only with explicit Allow", () => {
    const result = auditAiRobotsAllow(`
User-agent: GPTBot
Allow: /

User-agent: ClaudeBot
Disallow: /

User-agent: *
Disallow: /admin
`);
    expect(result.agentsWithAllow).toEqual(["GPTBot"]);
    expect(result.agentsMissingAllow).toContain("ClaudeBot");
    expect(result.agentsMissingAllow).toContain("Googlebot");
    expect(result.agentsWithAllow).not.toContain("Googlebot");
  });

  it("treats User-agent * Allow as covering all AI agents", () => {
    const result = auditAiRobotsAllow(`
User-agent: *
Allow: /
`);
    expect(result.agentsWithAllow).toEqual([...AI_ROBOTS_AGENTS]);
    expect(result.agentsMissingAllow).toEqual([]);
  });

  it("treats empty robots as all agents missing Allow", () => {
    const result = auditAiRobotsAllow("");
    expect(result.agentsWithAllow).toEqual([]);
    expect(result.agentsMissingAllow).toEqual([...AI_ROBOTS_AGENTS]);
  });

  it("is case-insensitive for agent matching", () => {
    const result = auditAiRobotsAllow(`
User-agent: gptbot
Allow: /public
`);
    expect(result.agentsWithAllow).toContain("GPTBot");
  });
});
