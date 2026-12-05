import { connection } from "next/server";
import { disconnectGitlab, toGitlabStatus } from "@/lib/gitlab/gitlab";
import {
  GITLAB_ENABLED,
  gitlabDisabledResponse,
} from "@/lib/gitlab/gitlab-feature";

export async function POST() {
  if (!GITLAB_ENABLED) return gitlabDisabledResponse();
  await connection();
  await disconnectGitlab();
  return Response.json(toGitlabStatus(null));
}
