import { connection } from "next/server";
import { readPrompts } from "@/lib/prompts/prompts";

export async function GET() {
  await connection();
  try {
    const prompts = await readPrompts();
    const activeCount = prompts.filter((prompt) => prompt.active).length;
    return Response.json({ activeCount });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load prompts.";
    return Response.json({ error: message }, { status: 500 });
  }
}
