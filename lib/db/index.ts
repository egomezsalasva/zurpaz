import { AsyncLocalStorage } from "node:async_hooks";
import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import ws from "ws";
import * as schema from "@/lib/db/schema";

neonConfig.webSocketConstructor = ws;

type Schema = typeof schema;

function createPoolDb() {
  const url = process.env.DATABASE_URL_POOLED?.trim();
  if (!url) {
    throw new Error("DATABASE_URL_POOLED is not set.");
  }
  const pool = new Pool({ connectionString: url });
  return drizzle(pool, { schema });
}

type PoolDb = ReturnType<typeof createPoolDb>;
type Tx = Parameters<Parameters<PoolDb["transaction"]>[0]>[0];

export type Db = Tx | PoolDb;

type RlsStore = {
  tx: Tx;
  clerkOrgId: string;
};

const rlsAls = new AsyncLocalStorage<RlsStore>();

let cached: PoolDb | undefined;

function getPoolDb(): PoolDb {
  if (!cached) cached = createPoolDb();
  return cached;
}

/**
 * Run `fn` inside a transaction with `app.clerk_org_id` set (transaction-local).
 * Nested calls with the same org reuse the active transaction.
 */
export async function withClerkOrgRls<T>(
  clerkOrgId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const existing = rlsAls.getStore();
  if (existing) {
    if (existing.clerkOrgId !== clerkOrgId) {
      throw new Error("Database org context mismatch.");
    }
    return fn();
  }

  return getPoolDb().transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('app.clerk_org_id', ${clerkOrgId}, true)`,
    );
    return rlsAls.run({ tx, clerkOrgId }, fn);
  });
}

/** Drizzle client for the active org RLS transaction. */
export function getDb(): Db {
  const store = rlsAls.getStore();
  if (!store) {
    throw new Error(
      "Database used outside withWorkspace / withClerkOrgRls scope.",
    );
  }
  return store.tx;
}
