-- Org RLS for zurpaz. Run as the database owner (DATABASE_URL).
--
-- Before this: create a non-bypass role in the Neon console (or SQL editor):
--   CREATE ROLE zurpaz_app WITH LOGIN PASSWORD '...';
-- Then point DATABASE_URL_POOLED at that role's connection string.

GRANT USAGE ON SCHEMA public TO zurpaz_app;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO zurpaz_app;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO zurpaz_app;

ALTER TABLE workspaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE recommendation_tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS workspaces_org_isolation ON workspaces;
CREATE POLICY workspaces_org_isolation ON workspaces
  FOR ALL
  USING (clerk_org_id = current_setting('app.clerk_org_id', true))
  WITH CHECK (clerk_org_id = current_setting('app.clerk_org_id', true));

DROP POLICY IF EXISTS prompts_org_isolation ON prompts;
CREATE POLICY prompts_org_isolation ON prompts
  FOR ALL
  USING (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS runs_org_isolation ON runs;
CREATE POLICY runs_org_isolation ON runs
  FOR ALL
  USING (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );

DROP POLICY IF EXISTS recommendation_tasks_org_isolation ON recommendation_tasks;
CREATE POLICY recommendation_tasks_org_isolation ON recommendation_tasks
  FOR ALL
  USING (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  )
  WITH CHECK (
    workspace_id IN (
      SELECT id FROM workspaces
      WHERE clerk_org_id = current_setting('app.clerk_org_id', true)
    )
  );
