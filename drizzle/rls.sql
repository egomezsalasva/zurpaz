-- Org RLS for zurpaz. Run as the database owner (DATABASE_URL).
--
-- Before this: create a non-bypass role in the Neon console (or SQL editor):
--   CREATE ROLE zurpaz_app WITH LOGIN PASSWORD '...' NOBYPASSRLS;
-- Then point DATABASE_URL_POOLED at that role's connection string.
--
-- Re-run this file whenever policies change. The app fails closed on boot
-- if FORCE RLS is missing or the pooled role can still see other orgs.

GRANT USAGE ON SCHEMA public TO zurpaz_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zurpaz_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zurpaz_app;

-- Never let the app role bypass policies.
ALTER ROLE zurpaz_app NOBYPASSRLS;

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recommendation_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE recommendation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger ENABLE ROW LEVEL SECURITY;

-- Table owners bypass RLS unless FORCE is set. Required for real isolation.
ALTER TABLE workspaces FORCE ROW LEVEL SECURITY;
ALTER TABLE prompts FORCE ROW LEVEL SECURITY;
ALTER TABLE runs FORCE ROW LEVEL SECURITY;
ALTER TABLE recommendation_tasks FORCE ROW LEVEL SECURITY;
ALTER TABLE recommendation_events FORCE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspaces_org_isolation ON workspaces;
CREATE POLICY workspaces_org_isolation ON workspaces
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND clerk_org_id = current_setting('app.clerk_org_id', true)
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND clerk_org_id = current_setting('app.clerk_org_id', true)
  );

DROP POLICY IF EXISTS prompts_org_isolation ON prompts;
CREATE POLICY prompts_org_isolation ON prompts
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS runs_org_isolation ON runs;
CREATE POLICY runs_org_isolation ON runs
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS recommendation_tasks_org_isolation ON recommendation_tasks;
CREATE POLICY recommendation_tasks_org_isolation ON recommendation_tasks
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS recommendation_events_org_isolation ON recommendation_events;
CREATE POLICY recommendation_events_org_isolation ON recommendation_events
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS credit_ledger_org_isolation ON credit_ledger;
CREATE POLICY credit_ledger_org_isolation ON credit_ledger
  FOR ALL
  USING (
    current_setting('app.clerk_org_id', true) <> ''
    AND clerk_org_id = current_setting('app.clerk_org_id', true)
  )
  WITH CHECK (
    current_setting('app.clerk_org_id', true) <> ''
    AND clerk_org_id = current_setting('app.clerk_org_id', true)
  );
