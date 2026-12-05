import { connection } from "next/server";
import { readGitlabConnection, toGitlabStatus } from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";

export async function GET() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  const gitlab = await readGitlabConnection();
  return Response.json(toGitlabStatus(gitlab));
}
