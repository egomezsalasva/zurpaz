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
  assertAppDbRole(url);
  const pool = new Pool({ connectionString: url });
  return drizzle(pool, { schema });
}

/** Fail closed if the pooled role can bypass RLS (common Neon misconfig). */
function assertAppDbRole(url: string) {
  let username = "";
  try {
    username = decodeURIComponent(new URL(url).username);
  } catch {
    return;
  }
  if (
    username === "neondb_owner" ||
    username === "postgres" ||
    username.endsWith("_owner")
  ) {
    throw new Error(
      `DATABASE_URL_POOLED must use the non-bypass zurpaz_app role, not "${username}".`,
    );
  }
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
let rlsReady: Promise<void> | undefined;

function getPoolDb(): PoolDb {
  if (!cached) cached = createPoolDb();
  return cached;
}

function firstRow(result: unknown): Record<string, unknown> | undefined {
  if (Array.isArray(result)) {
    const row = result[0];
    return row && typeof row === "object"
      ? (row as Record<string, unknown>)
      : undefined;
  }
  if (result && typeof result === "object" && "rows" in result) {
    const rows = (result as { rows: unknown }).rows;
    if (Array.isArray(rows)) {
      const row = rows[0];
      return row && typeof row === "object"
        ? (row as Record<string, unknown>)
        : undefined;
    }
  }
  return undefined;
}

function asBool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1;
}

function asNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : Number.NaN;
}

/**
 * Confirm the pooled role cannot bypass RLS and org policies are actually
 * filtering rows. Runs once per process; fails closed on misconfig.
 */
async function assertRlsEnforced(db: PoolDb): Promise<void> {
  await db.transaction(async (tx) => {
    const role = firstRow(
      await tx.execute(sql`
        select
          current_user as db_user,
          exists (
            select 1
            from pg_roles
            where rolname = current_user and rolbypassrls
          ) as bypasses_rls,
          (
            select coalesce(
              bool_and(c.relrowsecurity and c.relforcerowsecurity),
              false
            )
            from pg_class c
            join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public'
              and c.relkind = 'r'
              and c.relname in (
                'workspaces',
                'prompts',
                'runs',
                'recommendation_tasks',
                'recommendation_events',
                'credit_ledger'
              )
          ) as force_rls_ready
      `),
    );

    if (!role) {
      throw new Error("Could not verify database RLS configuration.");
    }
    if (asBool(role.bypasses_rls)) {
      throw new Error(
        `Database role "${String(role.db_user)}" has BYPASSRLS; use zurpaz_app without bypass.`,
      );
    }
    if (!asBool(role.force_rls_ready)) {
      throw new Error(
        "Org RLS is not forced on workspaces/prompts/runs/recommendation_tasks/recommendation_events/credit_ledger. Run drizzle/rls.sql as the database owner.",
      );
    }

    // Synthetic org must see zero workspaces if policies are live.
    await tx.execute(
      sql`select set_config('app.clerk_org_id', ${"__zurpaz_rls_probe__"}, true)`,
    );
    const probe = firstRow(
      await tx.execute(sql`select count(*)::int as n from workspaces`),
    );
    const n = asNumber(probe?.n);
    if (n !== 0) {
      throw new Error(
        `Org RLS probe failed: synthetic org visible workspaces=${String(probe?.n)}. Run drizzle/rls.sql as the database owner.`,
      );
    }
  });
}

function ensureRlsReady(db: PoolDb): Promise<void> {
  if (!rlsReady) {
    rlsReady = assertRlsEnforced(db).catch((error) => {
      rlsReady = undefined;
      throw error;
    });
  }
  return rlsReady;
}

/**
 * Run `fn` inside a transaction with `app.clerk_org_id` set (transaction-local).
 * Nested calls with the same org reuse the active transaction.
 */
export async function withClerkOrgRls<T>(
  clerkOrgId: string,
  fn: () => Promise<T>,
): Promise<T> {
  if (!clerkOrgId.trim()) {
    throw new Error("Missing clerk org id for RLS.");
  }

  const existing = rlsAls.getStore();
  if (existing) {
    if (existing.clerkOrgId !== clerkOrgId) {
      throw new Error("Database org context mismatch.");
    }
    return fn();
  }

  const db = getPoolDb();
  await ensureRlsReady(db);

  return db.transaction(async (tx) => {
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
