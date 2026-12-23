/** AI-relevant crawlers we expect to see with Allow in robots.txt. */
export const AI_ROBOTS_AGENTS = [
  "GPTBot",
  "ChatGPT-User",
  "OAI-SearchBot",
  "Google-Extended",
  "Googlebot",
  "anthropic-ai",
  "ClaudeBot",
  "PerplexityBot",
  "CCBot",
  "Bytespider",
] as const;

export type RobotsAllowAudit = {
  agentsWithAllow: string[];
  agentsMissingAllow: string[];
};

type RobotsGroup = {
  agents: string[];
  allows: string[];
  /** True once any Allow or Disallow directive appears in the group. */
  closed: boolean;
};

/**
 * An AI agent is "active" only if its group (or User-agent: *) has an explicit Allow path.
 */
export function auditAiRobotsAllow(robotsTxt: string): RobotsAllowAudit {
  const groups = parseRobotsGroups(robotsTxt);
  const agentsWithAllow: string[] = [];
  const agentsMissingAllow: string[] = [];

  for (const agent of AI_ROBOTS_AGENTS) {
    if (agentHasAllow(agent, groups)) {
      agentsWithAllow.push(agent);
    } else {
      agentsMissingAllow.push(agent);
    }
  }

  return { agentsWithAllow, agentsMissingAllow };
}

function agentHasAllow(agent: string, groups: RobotsGroup[]): boolean {
  const needle = agent.toLowerCase();
  return groups.some(
    (group) =>
      group.allows.length > 0 &&
      group.agents.some(
        (name) => name === "*" || name.toLowerCase() === needle,
      ),
  );
}

export function parseRobotsGroups(robotsTxt: string): RobotsGroup[] {
  const groups: RobotsGroup[] = [];
  let current: RobotsGroup | null = null;

  for (const rawLine of robotsTxt.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (!value) continue;

    if (key === "user-agent") {
      if (!current || current.closed) {
        current = { agents: [value], allows: [], closed: false };
        groups.push(current);
      } else {
        current.agents.push(value);
      }
      continue;
    }

    if (!current) {
      current = { agents: ["*"], allows: [], closed: false };
      groups.push(current);
    }

    if (key === "allow") {
      current.allows.push(value);
      current.closed = true;
      continue;
    }

    if (key === "disallow") {
      current.closed = true;
    }
  }

  return groups;
}
