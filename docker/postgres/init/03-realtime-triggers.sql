-- ============================================================================
-- Real-Time PostgreSQL LISTEN/NOTIFY Triggers (Channel: `legalease_changes`)
-- Streams live INSERT, UPDATE, and DELETE events to `/api/realtime/stream` (SSE).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.notify_realtime_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
  v_id TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_id := OLD.id::text;
  ELSE
    v_id := NEW.id::text;
  END IF;

  PERFORM pg_notify(
    'legalease_changes',
    json_build_object(
      'table', TG_TABLE_NAME,
      'op', TG_OP,
      'id', v_id,
      'ts', now()
    )::text
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE
  tbl TEXT;
  tables TEXT[] := ARRAY[
    'legal_documents',
    'legal_resources',
    'appointments',
    'appointment_messages',
    'notifications',
    'consultation_sessions',
    'payments',
    'lawyer_verifications'
  ];
BEGIN
  FOREACH tbl IN ARRAY tables LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_realtime_%I ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_realtime_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.notify_realtime_change();',
      tbl, tbl
    );
  END LOOP;
END $$;
