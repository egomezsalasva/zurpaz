import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import * as schema from "@/lib/db/schema";

neonConfig.webSocketConstructor = ws;

/**
 * Owner / bypass-RLS client for migrations-style jobs (cron, admin).
 * Uses DATABASE_URL (direct), not the app role pooled URL.
 */
function createAdminDb() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is not set.");
  }
  const pool = new Pool({ connectionString: url });
  return drizzle(pool, { schema });
}

type AdminDb = ReturnType<typeof createAdminDb>;

let cached: AdminDb | undefined;

export function getAdminDb(): AdminDb {
  if (!cached) cached = createAdminDb();
  return cached;
}
