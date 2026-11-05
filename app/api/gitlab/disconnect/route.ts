import { connection } from "next/server";
import { disconnectGitlab, toGitlabStatus } from "@/lib/gitlab";

export async function POST() {
  await connection();
  await disconnectGitlab();
  return Response.json(toGitlabStatus(null));
}
