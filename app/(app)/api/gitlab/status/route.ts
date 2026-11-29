import { connection } from "next/server";
import { GITLAB_ENABLED, gitlabDisabledResponse } from "@/lib/gitlab-feature";
import { readGitlabConnection, toGitlabStatus } from "@/lib/gitlab";

export async function GET() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  const gitlab = await readGitlabConnection();
  return Response.json(toGitlabStatus(gitlab));
}
