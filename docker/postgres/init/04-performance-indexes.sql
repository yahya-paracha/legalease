-- ============================================================================
-- LegalEase Pakistan — High-Performance PostgreSQL 16 Indexes
-- Accelerates portal queries, notifications, and appointments.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA extensions;

-- Hot-path indexes on notifications
CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON public.notifications (user_id, created_at DESC);

-- Refresh planner statistics immediately
ANALYZE;
