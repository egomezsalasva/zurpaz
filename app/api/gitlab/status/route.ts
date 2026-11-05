import { connection } from "next/server";
import { readGitlabConnection, toGitlabStatus } from "@/lib/gitlab";

export async function GET() {
  await connection();
  const gitlab = await readGitlabConnection();
  return Response.json(toGitlabStatus(gitlab));
}
