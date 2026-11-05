import { connection } from "next/server";
import { setGitlabSelectedProjects, toGitlabStatus } from "@/lib/gitlab";

export async function PUT(request: Request) {
  await connection();

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  if (typeof payload !== "object" || payload === null) {
    return Response.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.projectIds)) {
    return Response.json(
      { error: "Expected projectIds to be an array." },
      { status: 400 },
    );
  }

  const projectIds = record.projectIds.filter(
    (id): id is number => typeof id === "number" && Number.isInteger(id),
  );

  try {
    const gitlab = await setGitlabSelectedProjects(projectIds);
    return Response.json(toGitlabStatus(gitlab));
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save GitLab repos.";
    return Response.json({ error: message }, { status: 400 });
  }
}
