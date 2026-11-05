import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

const GITLAB_BASE = "https://gitlab.com";
const dataDir = path.join(process.cwd(), "data");
const gitlabPath = path.join(dataDir, "gitlab.json");

export type GitlabSelectedProject = {
  id: number;
  pathWithNamespace: string;
};

export type GitlabConnection = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  user?: { id: number; username: string };
  selectedProjectIds: number[];
  selectedProjects: GitlabSelectedProject[];
};

export type GitlabProject = {
  id: number;
  pathWithNamespace: string;
  description: string;
};

export type GitlabAppConfig = {
  applicationId: string;
  applicationSecret: string;
};

let writeTail: Promise<void> = Promise.resolve();

export function getGitlabAppConfig(): GitlabAppConfig | null {
  const applicationId = process.env.GITLAB_APPLICATION_ID?.trim();
  const applicationSecret = process.env.GITLAB_APPLICATION_SECRET?.trim();
  if (!applicationId || !applicationSecret) return null;
  return { applicationId, applicationSecret };
}

export function getGitlabMissingEnvKeys(): string[] {
  const missing: string[] = [];
  if (!process.env.GITLAB_APPLICATION_ID?.trim()) {
    missing.push("GITLAB_APPLICATION_ID");
  }
  if (!process.env.GITLAB_APPLICATION_SECRET?.trim()) {
    missing.push("GITLAB_APPLICATION_SECRET");
  }
  return missing;
}

export function isGitlabConfigured(): boolean {
  return getGitlabAppConfig() !== null;
}

export function gitlabRedirectUri(requestUrl: string): string {
  const origin = new URL(requestUrl).origin;
  return `${origin}/api/gitlab/oauth/callback`;
}

export function gitlabAuthorizeUrl(input: {
  applicationId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(`${GITLAB_BASE}/oauth/authorize`);
  url.searchParams.set("client_id", input.applicationId);
  url.searchParams.set("redirect_uri", input.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", input.state);
  url.searchParams.set("scope", "api");
  // Ask GitLab to show the permission screen even if previously authorized.
  url.searchParams.set("prompt", "consent");
  return url.toString();
}

export async function readGitlabConnection(): Promise<GitlabConnection | null> {
  await connection();
  return readStoredConnection();
}

export async function writeGitlabConnection(
  next: GitlabConnection,
): Promise<void> {
  await enqueueWrite(async () => {
    await writeConnectionFile(next);
  });
}

export async function clearGitlabConnection(): Promise<void> {
  await enqueueWrite(async () => {
    try {
      await unlink(gitlabPath);
    } catch (error) {
      if (!isMissingFile(error)) throw error;
    }
  });
}

/** Revoke GitLab tokens/grant, then delete local connection. */
export async function disconnectGitlab(): Promise<void> {
  const current = await readStoredConnection();
  if (current?.accessToken) {
    await revokeGitlabAuthorization(current);
  }
  await clearGitlabConnection();
}

async function revokeGitlabAuthorization(
  current: GitlabConnection,
): Promise<void> {
  const config = getGitlabAppConfig();
  const authHeaders = {
    Authorization: `Bearer ${current.accessToken}`,
    Accept: "application/json",
  };

  // Remove the app grant so the next Authorize shows consent again.
  // GitLab accepts either the numeric authorized-app id or the application uid.
  const revokeIds = new Set<string>();
  if (config) revokeIds.add(config.applicationId);

  try {
    const appsResponse = await fetch(
      `${GITLAB_BASE}/oauth/authorized_applications`,
      { headers: authHeaders },
    );
    if (appsResponse.ok) {
      const payload: unknown = await appsResponse.json();
      if (Array.isArray(payload)) {
        for (const item of payload) {
          if (!isRecord(item)) continue;
          const appId =
            typeof item.application_id === "string"
              ? item.application_id
              : typeof item.uid === "string"
                ? item.uid
                : null;
          if (config && appId && appId !== config.applicationId) continue;
          if (typeof item.id === "number" || typeof item.id === "string") {
            revokeIds.add(String(item.id));
          }
          if (appId) revokeIds.add(appId);
        }
      }
    }
  } catch {
    // Still try known application id + token revoke below.
  }

  for (const id of revokeIds) {
    await fetch(`${GITLAB_BASE}/oauth/authorized_applications/${id}`, {
      method: "DELETE",
      headers: authHeaders,
    }).catch(() => undefined);
  }

  if (config) {
    if (current.refreshToken) {
      await revokeOauthToken(config, current.refreshToken, "refresh_token");
    }
    await revokeOauthToken(config, current.accessToken, "access_token");
  }
}

async function revokeOauthToken(
  config: GitlabAppConfig,
  token: string,
  tokenTypeHint: "access_token" | "refresh_token",
): Promise<void> {
  const body = new URLSearchParams({
    client_id: config.applicationId,
    client_secret: config.applicationSecret,
    token,
    token_type_hint: tokenTypeHint,
  });
  await fetch(`${GITLAB_BASE}/oauth/revoke`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  }).catch(() => undefined);
}

export async function exchangeGitlabCode(input: {
  code: string;
  redirectUri: string;
}): Promise<GitlabConnection> {
  const config = getGitlabAppConfig();
  if (!config) throw new Error("GitLab is not configured.");

  const body = new URLSearchParams({
    client_id: config.applicationId,
    client_secret: config.applicationSecret,
    code: input.code,
    grant_type: "authorization_code",
    redirect_uri: input.redirectUri,
  });

  const tokenResponse = await fetch(`${GITLAB_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenResponse.ok) {
    const detail = await tokenResponse.text().catch(() => "");
    throw new Error(
      `GitLab token exchange failed (${tokenResponse.status})${detail ? `: ${detail}` : ""}`,
    );
  }

  const tokenPayload: unknown = await tokenResponse.json();
  if (
    !isRecord(tokenPayload) ||
    typeof tokenPayload.access_token !== "string"
  ) {
    throw new Error("GitLab token response was invalid.");
  }

  const accessToken = tokenPayload.access_token;
  const refreshToken =
    typeof tokenPayload.refresh_token === "string"
      ? tokenPayload.refresh_token
      : undefined;
  const expiresIn =
    typeof tokenPayload.expires_in === "number"
      ? tokenPayload.expires_in
      : null;
  const expiresAt =
    expiresIn !== null ? Date.now() + expiresIn * 1000 : undefined;

  const user = await fetchGitlabUser(accessToken);
  return {
    accessToken,
    refreshToken,
    expiresAt,
    user,
    selectedProjectIds: [],
    selectedProjects: [],
  };
}

export async function listGitlabProjects(): Promise<GitlabProject[]> {
  const connectionState = await getValidConnection();
  if (!connectionState) throw new Error("GitLab is not connected.");

  const projects: GitlabProject[] = [];
  let page = 1;
  while (page <= 10) {
    const response = await gitlabApi(
      connectionState,
      `/api/v4/projects?membership=true&simple=true&per_page=100&page=${page}&order_by=path&sort=asc`,
    );
    if (!response.ok) {
      throw new Error(`Could not list GitLab projects (${response.status}).`);
    }
    const payload: unknown = await response.json();
    if (!Array.isArray(payload) || payload.length === 0) break;
    for (const item of payload) {
      if (!isRecord(item)) continue;
      if (typeof item.id !== "number") continue;
      if (typeof item.path_with_namespace !== "string") continue;
      projects.push({
        id: item.id,
        pathWithNamespace: item.path_with_namespace,
        description:
          typeof item.description === "string" ? item.description : "",
      });
    }
    if (payload.length < 100) break;
    page += 1;
  }
  return projects;
}

export async function setGitlabSelectedProjects(
  projectIds: number[],
): Promise<GitlabConnection> {
  const uniqueIds = [
    ...new Set(projectIds.filter((id) => Number.isInteger(id))),
  ];
  const available = await listGitlabProjects();
  const byId = new Map(available.map((project) => [project.id, project]));
  const selectedProjects: GitlabSelectedProject[] = [];
  for (const id of uniqueIds) {
    const project = byId.get(id);
    if (!project) {
      throw new Error(
        `Project ${id} is not available for this GitLab account.`,
      );
    }
    selectedProjects.push({
      id: project.id,
      pathWithNamespace: project.pathWithNamespace,
    });
  }

  const current = await getValidConnection();
  if (!current) throw new Error("GitLab is not connected.");

  const next: GitlabConnection = {
    ...current,
    selectedProjectIds: selectedProjects.map((project) => project.id),
    selectedProjects,
  };
  await writeGitlabConnection(next);
  return next;
}

export function toGitlabStatus(connectionState: GitlabConnection | null) {
  return {
    configured: isGitlabConfigured(),
    missingEnv: getGitlabMissingEnvKeys(),
    connected: Boolean(connectionState?.accessToken),
    user: connectionState?.user ?? null,
    selectedRepos: connectionState?.selectedProjects ?? [],
  };
}

export type CreatedGitlabIssue = {
  projectId: number;
  issueIid: number;
  webUrl: string;
};

export type GitlabIssueSnapshot = {
  state: "opened" | "closed";
  labels: string[];
};

export type GitlabIssueLookup =
  | { kind: "found"; issue: GitlabIssueSnapshot }
  | { kind: "missing" }
  | { kind: "error" };

export async function getGitlabIssue(input: {
  projectId: number;
  issueIid: number;
}): Promise<GitlabIssueLookup> {
  const connectionState = await getValidConnection();
  if (!connectionState) return { kind: "error" };

  const issueResponse = await gitlabApi(
    connectionState,
    `/api/v4/projects/${input.projectId}/issues/${input.issueIid}`,
  );
  if (issueResponse.ok) {
    const snapshot = parseIssueSnapshot(await issueResponse.json());
    if (snapshot) return { kind: "found", issue: snapshot };
  } else if (issueResponse.status !== 404) {
    return { kind: "error" };
  }

  // Newer GitLab UIs use work items; fall back if classic issues lookup fails.
  const workItemsResponse = await gitlabApi(
    connectionState,
    `/api/v4/projects/${input.projectId}/work_items?iids[]=${input.issueIid}`,
  );
  if (workItemsResponse.ok) {
    const workPayload: unknown = await workItemsResponse.json();
    if (Array.isArray(workPayload) && workPayload.length > 0) {
      const snapshot = parseWorkItemSnapshot(workPayload[0]);
      if (snapshot) return { kind: "found", issue: snapshot };
    }
    return { kind: "missing" };
  }
  if (workItemsResponse.status === 404 || issueResponse.status === 404) {
    return { kind: "missing" };
  }
  return { kind: "error" };
}

function parseIssueSnapshot(payload: unknown): GitlabIssueSnapshot | null {
  if (!isRecord(payload)) return null;
  if (payload.state !== "opened" && payload.state !== "closed") return null;
  return { state: payload.state, labels: readLabelNames(payload.labels) };
}

function parseWorkItemSnapshot(payload: unknown): GitlabIssueSnapshot | null {
  if (!isRecord(payload)) return null;
  const state =
    payload.state === "opened" || payload.state === "closed"
      ? payload.state
      : payload.state === "open"
        ? "opened"
        : null;
  if (!state) return null;
  return { state, labels: readLabelNames(payload.labels) };
}

function readLabelNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const labels: string[] = [];
  for (const label of value) {
    if (typeof label === "string") labels.push(label);
    else if (isRecord(label) && typeof label.name === "string") {
      labels.push(label.name);
    } else if (isRecord(label) && typeof label.title === "string") {
      labels.push(label.title);
    }
  }
  return labels;
}

export async function closeGitlabIssue(input: {
  projectId: number;
  issueIid: number;
}): Promise<void> {
  const connectionState = await getValidConnection();
  if (!connectionState) throw new Error("GitLab is not connected.");

  const response = await fetch(
    `${GITLAB_BASE}/api/v4/projects/${input.projectId}/issues/${input.issueIid}`,
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${connectionState.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ state_event: "close" }),
    },
  );
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Could not close GitLab issue (${response.status})${detail ? `: ${detail}` : ""}`,
    );
  }
}

export async function createGitlabIssue(input: {
  projectId: number;
  title: string;
  description: string;
}): Promise<CreatedGitlabIssue> {
  const connectionState = await getValidConnection();
  if (!connectionState) throw new Error("GitLab is not connected.");

  const allowed = connectionState.selectedProjectIds.includes(input.projectId);
  if (!allowed) {
    throw new Error("That project is not in your selected GitLab repos.");
  }

  const title = input.title.trim();
  const description = input.description.trim();
  if (!title) throw new Error("Issue title is required.");

  const response = await fetch(
    `${GITLAB_BASE}/api/v4/projects/${input.projectId}/issues`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${connectionState.accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ title, description }),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Could not create GitLab issue (${response.status})${detail ? `: ${detail}` : ""}`,
    );
  }

  const payload: unknown = await response.json();
  if (
    !isRecord(payload) ||
    typeof payload.iid !== "number" ||
    typeof payload.web_url !== "string"
  ) {
    throw new Error("GitLab create-issue response was invalid.");
  }

  return {
    projectId: input.projectId,
    issueIid: payload.iid,
    webUrl: payload.web_url,
  };
}

async function getValidConnection(): Promise<GitlabConnection | null> {
  let current = await readGitlabConnection();
  if (!current?.accessToken) return null;
  if (
    current.expiresAt &&
    current.expiresAt < Date.now() + 60_000 &&
    current.refreshToken
  ) {
    current = await refreshGitlabToken(current);
  }
  return current;
}

async function refreshGitlabToken(
  current: GitlabConnection,
): Promise<GitlabConnection> {
  const config = getGitlabAppConfig();
  if (!config || !current.refreshToken) return current;

  const body = new URLSearchParams({
    client_id: config.applicationId,
    client_secret: config.applicationSecret,
    refresh_token: current.refreshToken,
    grant_type: "refresh_token",
  });

  const tokenResponse = await fetch(`${GITLAB_BASE}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!tokenResponse.ok) {
    throw new Error(`GitLab token refresh failed (${tokenResponse.status}).`);
  }

  const tokenPayload: unknown = await tokenResponse.json();
  if (
    !isRecord(tokenPayload) ||
    typeof tokenPayload.access_token !== "string"
  ) {
    throw new Error("GitLab refresh response was invalid.");
  }

  const expiresIn =
    typeof tokenPayload.expires_in === "number"
      ? tokenPayload.expires_in
      : null;
  const next: GitlabConnection = {
    ...current,
    accessToken: tokenPayload.access_token,
    refreshToken:
      typeof tokenPayload.refresh_token === "string"
        ? tokenPayload.refresh_token
        : current.refreshToken,
    expiresAt:
      expiresIn !== null ? Date.now() + expiresIn * 1000 : current.expiresAt,
  };
  await writeGitlabConnection(next);
  return next;
}

async function gitlabApi(
  connectionState: GitlabConnection,
  pathAndQuery: string,
): Promise<Response> {
  return fetch(`${GITLAB_BASE}${pathAndQuery}`, {
    headers: {
      Authorization: `Bearer ${connectionState.accessToken}`,
      Accept: "application/json",
    },
  });
}

async function fetchGitlabUser(
  accessToken: string,
): Promise<{ id: number; username: string }> {
  const response = await fetch(`${GITLAB_BASE}/api/v4/user`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Could not load GitLab user (${response.status}).`);
  }
  const payload: unknown = await response.json();
  if (
    !isRecord(payload) ||
    typeof payload.id !== "number" ||
    typeof payload.username !== "string"
  ) {
    throw new Error("GitLab user response was invalid.");
  }
  return { id: payload.id, username: payload.username };
}

async function readStoredConnection(): Promise<GitlabConnection | null> {
  try {
    return parseConnection(await readFile(gitlabPath, "utf8"));
  } catch (error) {
    if (!isMissingFile(error)) throw error;
    return null;
  }
}

async function writeConnectionFile(next: GitlabConnection): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  const temporaryPath = path.join(
    dataDir,
    `.gitlab-${process.pid}-${randomUUID()}.tmp`,
  );
  await writeFile(temporaryPath, `${JSON.stringify(next, null, 2)}\n`);
  try {
    await rename(temporaryPath, gitlabPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => undefined);
    throw error;
  }
}

async function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const write = writeTail.then(task, task);
  writeTail = write.then(
    () => undefined,
    () => undefined,
  );
  await write;
}

function parseConnection(raw: string): GitlabConnection {
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed) || typeof parsed.accessToken !== "string") {
    throw new Error("data/gitlab.json is invalid.");
  }
  const selectedProjects: GitlabSelectedProject[] = Array.isArray(
    parsed.selectedProjects,
  )
    ? parsed.selectedProjects.flatMap((item) => {
        if (!isRecord(item)) return [];
        if (typeof item.id !== "number") return [];
        if (typeof item.pathWithNamespace !== "string") return [];
        return [
          {
            id: item.id,
            pathWithNamespace: item.pathWithNamespace,
          },
        ];
      })
    : [];

  return {
    accessToken: parsed.accessToken,
    refreshToken:
      typeof parsed.refreshToken === "string" ? parsed.refreshToken : undefined,
    expiresAt:
      typeof parsed.expiresAt === "number" ? parsed.expiresAt : undefined,
    user:
      isRecord(parsed.user) &&
      typeof parsed.user.id === "number" &&
      typeof parsed.user.username === "string"
        ? { id: parsed.user.id, username: parsed.user.username }
        : undefined,
    selectedProjectIds: selectedProjects.map((project) => project.id),
    selectedProjects,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
