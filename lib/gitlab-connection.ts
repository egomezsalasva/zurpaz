export type GitlabStatusRepo = {
  id: number;
  pathWithNamespace: string;
};

export type GitlabStatus = {
  configured: boolean;
  missingEnv: string[];
  connected: boolean;
  user: { id: number; username: string } | null;
  selectedRepos: GitlabStatusRepo[];
};

export type GitlabProjectOption = {
  id: number;
  pathWithNamespace: string;
  description: string;
};

export async function fetchGitlabStatus(): Promise<GitlabStatus> {
  const response = await fetch("/api/gitlab/status", { cache: "no-store" });
  if (!response.ok) {
    throw new Error("Could not load GitLab status.");
  }
  return (await response.json()) as GitlabStatus;
}

export async function disconnectGitlab(): Promise<GitlabStatus> {
  const response = await fetch("/api/gitlab/disconnect", { method: "POST" });
  if (!response.ok) {
    throw new Error("Could not disconnect GitLab.");
  }
  return (await response.json()) as GitlabStatus;
}

export async function fetchGitlabProjects(): Promise<GitlabProjectOption[]> {
  const response = await fetch("/api/gitlab/projects", { cache: "no-store" });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "Could not load GitLab projects.";
    throw new Error(message);
  }
  if (
    typeof payload !== "object" ||
    payload === null ||
    !Array.isArray((payload as { projects?: unknown }).projects)
  ) {
    throw new Error("GitLab projects response was invalid.");
  }
  return (payload as { projects: GitlabProjectOption[] }).projects;
}

export async function saveGitlabRepos(
  projectIds: number[],
): Promise<GitlabStatus> {
  const response = await fetch("/api/gitlab/repos", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ projectIds }),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "Could not save GitLab repos.";
    throw new Error(message);
  }
  return payload as GitlabStatus;
}

export async function syncGitlabIssues(): Promise<{ board: unknown | null }> {
  const response = await fetch("/api/gitlab/sync", { method: "POST" });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "Could not sync GitLab issues.";
    throw new Error(message);
  }
  return payload as { board: unknown | null };
}

export async function createGitlabIssueForTask(input: {
  taskId: string;
  projectId: number;
}): Promise<{ board: unknown; issue: { webUrl: string; issueIid: number } }> {
  const response = await fetch("/api/gitlab/issues", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "error" in payload &&
      typeof (payload as { error: unknown }).error === "string"
        ? (payload as { error: string }).error
        : "Could not create GitLab issue.";
    throw new Error(message);
  }
  return payload as {
    board: unknown;
    issue: { webUrl: string; issueIid: number };
  };
}
