import { connection } from "next/server";
import { clearGitlabConnection, toGitlabStatus } from "@/lib/gitlab";

export async function POST() {
  await connection();
  await clearGitlabConnection();
  return Response.json(toGitlabStatus(null));
}
