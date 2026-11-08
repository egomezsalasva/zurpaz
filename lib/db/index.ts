import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/lib/db/schema";

function createDb() {
  const url = process.env.DATABASE_URL_POOLED?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_POOLED is not set.");
  }
  return drizzle({ client: neon(url), schema });
}

export type Db = ReturnType<typeof createDb>;

let cached: Db | undefined;

/** Server-only Drizzle client (Neon pooled HTTP). Lazy so imports don't require env at build time. */
export function getDb(): Db {
  if (!cached) cached = createDb();
  return cached;
}
