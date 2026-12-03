-- Speeds listDueAutorunWorkspaces (due filter + ORDER BY next_at).
-- Also applied via drizzle-kit push from lib/db/schema.ts.
CREATE INDEX IF NOT EXISTS workspaces_visibility_autorun_next_at_idx
  ON workspaces (visibility_autorun_next_at);
