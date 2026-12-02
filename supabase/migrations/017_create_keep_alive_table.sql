-- Heartbeat table used by the /api/keep-alive route.
-- Every request inserts one row, which produces real Postgres write activity
-- and therefore keeps the Supabase free-plan project from being paused for
-- inactivity. Free projects are paused after ~7 days with too few database
-- queries; gateway-only 200 responses do not reset that timer.

CREATE TABLE IF NOT EXISTS keep_alive (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  pinged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  source TEXT NOT NULL DEFAULT 'cron'
);

CREATE INDEX IF NOT EXISTS idx_keep_alive_pinged_at
  ON keep_alive(pinged_at DESC);

ALTER TABLE keep_alive ENABLE ROW LEVEL SECURITY;

-- The API route uses the service role key when it is configured (that bypasses
-- RLS). This policy lets the route work with the public anon/publishable key as
-- a fallback. There are intentionally no SELECT/UPDATE/DELETE policies, so
-- heartbeats cannot be read or altered with the public key.
DROP POLICY IF EXISTS "Anon can insert keep alive heartbeats" ON keep_alive;
CREATE POLICY "Anon can insert keep alive heartbeats"
  ON keep_alive
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- The anon role needs table + identity sequence privileges for the fallback
-- insert path. The service role already has full access.
GRANT INSERT ON keep_alive TO anon;
GRANT USAGE, SELECT ON SEQUENCE keep_alive_id_seq TO anon;
