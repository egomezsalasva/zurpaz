import { connection } from "next/server";
import { GITLAB_ENABLED, gitlabDisabledResponse } from "@/lib/gitlab-feature";
import { disconnectGitlab, toGitlabStatus } from "@/lib/gitlab";

export async function POST() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  await disconnectGitlab();
  return Response.json(toGitlabStatus(null));
}
