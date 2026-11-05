import { connection } from "next/server";
import { listGitlabProjects } from "@/lib/gitlab";

export async function GET() {
  await connection();
  try {
    const projects = await listGitlabProjects();
    return Response.json({ projects });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not list GitLab projects.";
    return Response.json({ error: message }, { status: 400 });
  }
}
