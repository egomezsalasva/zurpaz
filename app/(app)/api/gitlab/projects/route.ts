import { connection } from "next/server";
import { listGitlabProjects } from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";

export async function GET() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  try {
    const projects = await listGitlabProjects();
    return Response.json({ projects });
  } catch (error) {
    console.error("GitLab list projects failed:", error);
    return Response.json(
      { error: "Could not list GitLab projects." },
      { status: 400 },
    );
  }
}
