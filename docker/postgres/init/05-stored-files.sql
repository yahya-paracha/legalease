-- ============================================================================
-- PostgreSQL Native Binary File Storage (`public.stored_files`)
-- Replaces Cloudinary & external object storage — 100% PostgreSQL-backed.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.stored_files (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  bucket TEXT NOT NULL,
  file_path TEXT NOT NULL,
  original_name TEXT,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  size_bytes INTEGER NOT NULL DEFAULT 0,
  data BYTEA NOT NULL,
  uploaded_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (bucket, file_path)
);

CREATE INDEX IF NOT EXISTS stored_files_bucket_path_idx
  ON public.stored_files (bucket, file_path);

DROP TRIGGER IF EXISTS stored_files_set_updated_at ON public.stored_files;
CREATE TRIGGER stored_files_set_updated_at
  BEFORE UPDATE ON public.stored_files
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
