import { connection } from "next/server";
import { listGitlabProjects } from "@/lib/gitlab";

export async function GET() {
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
