-- ============================================================================
-- ============================================================================
-- LegalEase Pakistan — Pure PostgreSQL 16 Unified Database Schema
-- Includes pgvector, PostGIS, pgcrypto, uuid-ossp, native auth, and RPCs.
-- Zero Supabase dependencies.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. EXTENSIONS
-- ----------------------------------------------------------------------------

-- ----------------------------------------------------------------------------
-- 1.5. NATIVE POSTGRESQL USERS & AUTH CONTEXT (Replaces Supabase public.users)
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS extensions;
CREATE EXTENSION IF NOT EXISTS "vector" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "postgis" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.current_user_id()
RETURNS UUID LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.current_user_id', true), '')::uuid;
$$;

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY DEFAULT extensions.gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  encrypted_password TEXT NOT NULL,
  email_confirmed_at TIMESTAMPTZ DEFAULT now(),
  raw_user_meta_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  raw_app_meta_data JSONB NOT NULL DEFAULT '{"provider":"email","providers":["email"]}'::jsonb,
  last_sign_in_at TIMESTAMPTZ,
  reset_token TEXT,
  reset_token_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS users_email_lower_idx ON public.users (lower(email));


-- ----------------------------------------------------------------------------
-- 2. SHARED HELPER FUNCTIONS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- Admin check helper
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM public.profiles WHERE id = public.current_user_id() AND role = 'admin');
END;
$$;

-- Prevent direct profile role elevation
CREATE OR REPLACE FUNCTION public.prevent_profile_role_change()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Profile role cannot be changed directly';
  END IF;
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. PROFILES TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES public.users (id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'lawyer', 'admin')),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  city TEXT,
  area TEXT,
  preferred_language TEXT DEFAULT 'English',
  avatar_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  notification_preferences JSONB NOT NULL DEFAULT '{"email_appointments": true, "email_payments": true, "email_marketing": false, "in_app_all": true}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing tables
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS area TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS preferred_language TEXT DEFAULT 'English';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notification_preferences JSONB NOT NULL DEFAULT '{"email_appointments": true, "email_payments": true, "email_marketing": false, "in_app_all": true}'::jsonb;

CREATE INDEX IF NOT EXISTS profiles_role_idx ON public.profiles (role);
CREATE INDEX IF NOT EXISTS profiles_city_idx ON public.profiles (city);

DROP TRIGGER IF EXISTS profiles_set_updated_at ON public.profiles;
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

DROP TRIGGER IF EXISTS profiles_prevent_role_change ON public.profiles;
CREATE TRIGGER profiles_prevent_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_change();

-- ----------------------------------------------------------------------------
-- 4. LAWYER PROFILES TABLE (Must precede handle_new_user)
-- ----------------------------------------------------------------------------
-- Self-healing: if an old legacy prototype table existed with user_id instead of id, recreate cleanly
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'lawyer_profiles' AND column_name = 'user_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_schema = 'public' AND table_name = 'lawyer_profiles' AND column_name = 'id'
  ) THEN
    DROP TABLE public.lawyer_profiles CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.lawyer_profiles (
  id UUID PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  bar_council_number TEXT,
  bar_council_name TEXT,
  bar_council TEXT,
  bar_license_number TEXT,
  enrolment_year INTEGER,
  years_of_experience INTEGER NOT NULL DEFAULT 0,
  professional_title TEXT NOT NULL DEFAULT 'Advocate High Court',
  bio TEXT,
  city TEXT,
  area TEXT,
  office_name TEXT,
  office_address TEXT,
  postal_code TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  office_location extensions.geography(Point, 4326),
  primary_specialization TEXT,
  specializations TEXT[] NOT NULL DEFAULT '{}',
  languages TEXT[] NOT NULL DEFAULT ARRAY['English', 'Urdu'],
  education TEXT,
  license_issue_date DATE,
  consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 3000,
  consultation_duration INTEGER NOT NULL DEFAULT 60,
  offers_in_person BOOLEAN NOT NULL DEFAULT true,
  offers_video BOOLEAN NOT NULL DEFAULT true,
  offers_phone BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT false,
  verification_status TEXT NOT NULL DEFAULT 'not_submitted'
    CHECK (verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'needs_info', 'suspended')),
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  bank_name TEXT,
  bank_account_title TEXT,
  bank_iban TEXT,
  rating NUMERIC(3,2) NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing lawyer_profiles tables
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS is_published BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'not_submitted';
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS professional_title TEXT NOT NULL DEFAULT 'Advocate High Court';
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bar_council_number TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bar_council_name TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bar_council TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bar_license_number TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS postal_code TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS languages TEXT[] NOT NULL DEFAULT ARRAY['English', 'Urdu'];
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS education TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS license_issue_date DATE;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS enrolment_year INTEGER;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS years_of_experience INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bio TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS city TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS area TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS office_name TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS office_address TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS office_location extensions.geography(Point, 4326);
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS primary_specialization TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS specializations TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 3000;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS consultation_duration INTEGER NOT NULL DEFAULT 60;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS offers_in_person BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS offers_video BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS offers_phone BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bank_account_title TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS bank_iban TEXT;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS rating NUMERIC(3,2) NOT NULL DEFAULT 0;
ALTER TABLE public.lawyer_profiles ADD COLUMN IF NOT EXISTS review_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE public.lawyer_profiles DROP CONSTRAINT IF EXISTS lawyer_profiles_verification_status_check;
ALTER TABLE public.lawyer_profiles ADD CONSTRAINT lawyer_profiles_verification_status_check
  CHECK (verification_status IN ('not_submitted', 'pending', 'verified', 'rejected', 'needs_info', 'suspended'));

CREATE INDEX IF NOT EXISTS lawyer_profiles_pub_ver_idx
  ON public.lawyer_profiles (is_published, verification_status);
CREATE INDEX IF NOT EXISTS lawyer_profiles_city_idx
  ON public.lawyer_profiles (city);
CREATE INDEX IF NOT EXISTS lawyer_profiles_specialization_idx
  ON public.lawyer_profiles (primary_specialization);
CREATE INDEX IF NOT EXISTS lawyer_profiles_location_gist
  ON public.lawyer_profiles USING gist (office_location);

DROP TRIGGER IF EXISTS lawyer_profiles_set_updated_at ON public.lawyer_profiles;
CREATE TRIGGER lawyer_profiles_set_updated_at
  BEFORE UPDATE ON public.lawyer_profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 5. AUTH USER SIGN-UP TRIGGER (Now both profiles and lawyer_profiles exist)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  meta JSONB := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  requested_role TEXT := lower(trim(coalesce(meta->>'role', 'citizen')));
  full_name TEXT := nullif(trim(coalesce(meta->>'full_name', '')), '');
BEGIN
  IF requested_role NOT IN ('citizen', 'lawyer') THEN requested_role := 'citizen'; END IF;

  INSERT INTO public.profiles (id, role, full_name, email, phone, city, avatar_url)
  VALUES (
    new.id,
    requested_role,
    coalesce(full_name, split_part(coalesce(new.email, ''), '@', 1)),
    coalesce(new.email, ''),
    nullif(trim(coalesce(meta->>'phone', '')), ''),
    nullif(trim(coalesce(meta->>'city', '')), ''),
    nullif(trim(coalesce(meta->>'avatar_url', '')), '')
  ) ON CONFLICT (id) DO NOTHING;

  -- If lawyer: create lawyer_profiles with is_published=FALSE (must be verified first)
  IF requested_role = 'lawyer' THEN
    INSERT INTO public.lawyer_profiles (id, professional_title, city, verification_status, is_published)
    VALUES (new.id, 'Advocate High Court', nullif(trim(coalesce(meta->>'city', '')), ''), 'not_submitted', false)
    ON CONFLICT (id) DO NOTHING;
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON public.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- 6. LAWYER VERIFICATIONS (License & Bar Council Proofs)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lawyer_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  bar_council TEXT NOT NULL,
  license_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'verified', 'needs_info', 'rejected', 'suspended')),
  id_card_front_url TEXT,
  id_card_back_url TEXT,
  license_document_url TEXT,
  license_document_path TEXT,
  additional_document_path TEXT,
  admin_note TEXT,
  lawyer_visible_note TEXT,
  reviewed_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing lawyer_verifications
ALTER TABLE public.lawyer_verifications ADD COLUMN IF NOT EXISTS license_document_path TEXT;
ALTER TABLE public.lawyer_verifications ADD COLUMN IF NOT EXISTS additional_document_path TEXT;
ALTER TABLE public.lawyer_verifications ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS lawyer_verifications_lawyer_idx
  ON public.lawyer_verifications (lawyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS lawyer_verifications_status_idx
  ON public.lawyer_verifications (status);

DROP TRIGGER IF EXISTS lawyer_verifications_set_updated_at ON public.lawyer_verifications;
CREATE TRIGGER lawyer_verifications_set_updated_at
  BEFORE UPDATE ON public.lawyer_verifications
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Synchronize lawyer_profiles verification status when verification is reviewed
CREATE OR REPLACE FUNCTION public.sync_lawyer_verification_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.lawyer_profiles
  SET
    verification_status = NEW.status,
    verified_at = CASE WHEN NEW.status = 'verified' THEN now() ELSE verified_at END,
    rejection_reason = CASE WHEN NEW.status = 'rejected' THEN coalesce(NEW.lawyer_visible_note, NEW.admin_note) ELSE NULL END,
    is_published = CASE WHEN NEW.status = 'verified' THEN is_published ELSE false END,
    updated_at = now()
  WHERE id = NEW.lawyer_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_lawyer_verification_status ON public.lawyer_verifications;
CREATE TRIGGER trg_sync_lawyer_verification_status
  AFTER INSERT OR UPDATE OF status ON public.lawyer_verifications
  FOR EACH ROW EXECUTE FUNCTION public.sync_lawyer_verification_status();

-- ----------------------------------------------------------------------------
-- 7. LAWYER AVAILABILITY & TIME OFF
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.lawyer_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  slot_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (slot_duration_minutes BETWEEN 15 AND 180),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT lawyer_availability_time_check CHECK (end_time > start_time)
);

ALTER TABLE public.lawyer_availability ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS lawyer_availability_idx
  ON public.lawyer_availability (lawyer_id, day_of_week);

CREATE TABLE IF NOT EXISTS public.lawyer_time_off (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  start_date DATE DEFAULT CURRENT_DATE,
  end_date DATE DEFAULT CURRENT_DATE,
  start_datetime TIMESTAMPTZ,
  end_datetime TIMESTAMPTZ,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing lawyer_time_off
ALTER TABLE public.lawyer_time_off ADD COLUMN IF NOT EXISTS start_datetime TIMESTAMPTZ;
ALTER TABLE public.lawyer_time_off ADD COLUMN IF NOT EXISTS end_datetime TIMESTAMPTZ;
ALTER TABLE public.lawyer_time_off ALTER COLUMN start_date DROP NOT NULL;
ALTER TABLE public.lawyer_time_off ALTER COLUMN end_date DROP NOT NULL;
ALTER TABLE public.lawyer_time_off ALTER COLUMN start_date SET DEFAULT CURRENT_DATE;
ALTER TABLE public.lawyer_time_off ALTER COLUMN end_date SET DEFAULT CURRENT_DATE;

CREATE INDEX IF NOT EXISTS lawyer_time_off_idx
  ON public.lawyer_time_off (lawyer_id, start_date, end_date);
CREATE INDEX IF NOT EXISTS lawyer_time_off_dt_idx
  ON public.lawyer_time_off (lawyer_id, start_datetime, end_datetime);

-- ----------------------------------------------------------------------------
-- 8. PLATFORM SETTINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  description TEXT,
  updated_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. APPOINTMENTS & AGREEMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  appointment_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  consultation_type TEXT NOT NULL DEFAULT 'in_person'
    CHECK (consultation_type IN ('in_person', 'video', 'phone')),
  legal_category TEXT,
  subject TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled', 'completed')),
  consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee_type TEXT NOT NULL DEFAULT 'percentage',
  tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  lawyer_receivable NUMERIC(10,2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid'
    CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'waived')),
  duration_minutes INTEGER NOT NULL DEFAULT 60
    CHECK (duration_minutes BETWEEN 60 AND 180),
  settlement_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (settlement_status IN ('pending', 'eligible', 'transferred', 'failed', 'waived')),
  settlement_reference TEXT,
  completed_at TIMESTAMPTZ,
  completed_by TEXT,
  early_completion_reason TEXT,
  completed_early BOOLEAN NOT NULL DEFAULT false,
  rating_submitted BOOLEAN NOT NULL DEFAULT false,
  stripe_checkout_url TEXT,
  stripe_session_id TEXT,
  cancelled_by TEXT CHECK (cancelled_by IN ('citizen', 'lawyer', 'admin')),
  cancelled_at TIMESTAMPTZ,
  cancellation_reason TEXT,
  citizen_notes TEXT,
  lawyer_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing appointments tables
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS platform_fee_type TEXT NOT NULL DEFAULT 'percentage';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS total_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS lawyer_receivable NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS payment_status TEXT NOT NULL DEFAULT 'unpaid';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS duration_minutes INTEGER NOT NULL DEFAULT 60;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS settlement_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS settlement_reference TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS completed_by TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS early_completion_reason TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS completed_early BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS rating_submitted BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS stripe_checkout_url TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancelled_by TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS citizen_notes TEXT;
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS lawyer_notes TEXT;

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_payment_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_payment_status_check
  CHECK (payment_status IN ('unpaid', 'pending', 'paid', 'failed', 'refunded', 'waived'));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_settlement_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_settlement_status_check
  CHECK (settlement_status IN ('pending', 'eligible', 'transferred', 'failed', 'waived'));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_duration_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_duration_check
  CHECK (duration_minutes BETWEEN 60 AND 180);

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_lawyer_profile_fkey;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_lawyer_profile_fkey
  FOREIGN KEY (lawyer_id) REFERENCES public.lawyer_profiles (id) ON DELETE CASCADE;

CREATE UNIQUE INDEX IF NOT EXISTS appointments_no_double_booking_idx
  ON public.appointments (lawyer_id, appointment_date, start_time)
  WHERE status IN ('pending', 'confirmed');

CREATE INDEX IF NOT EXISTS appointments_citizen_idx ON public.appointments (citizen_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS appointments_lawyer_idx ON public.appointments (lawyer_id, appointment_date DESC);
CREATE INDEX IF NOT EXISTS appointments_status_idx ON public.appointments (status, appointment_date DESC);

DROP TRIGGER IF EXISTS appointments_set_updated_at ON public.appointments;
CREATE TRIGGER appointments_set_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Immutable fee snapshot + terms acceptance
CREATE TABLE IF NOT EXISTS public.appointment_agreements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL UNIQUE REFERENCES public.appointments (id) ON DELETE CASCADE,
  agreement_version TEXT NOT NULL DEFAULT '1.0',
  cancellation_policy_version TEXT NOT NULL DEFAULT '1.0',
  refund_policy_version TEXT NOT NULL DEFAULT '1.0',
  consultation_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee NUMERIC(10,2) NOT NULL DEFAULT 0,
  platform_fee_type TEXT NOT NULL DEFAULT 'percentage',
  tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  lawyer_receivable NUMERIC(10,2) NOT NULL DEFAULT 0,
  citizen_accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  citizen_ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 10. LIVEKIT CONSULTATIONS & PRESENCE TRACKING
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.consultation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL UNIQUE REFERENCES public.appointments (id) ON DELETE CASCADE,
  room_name TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN (
      'pending',
      'waiting_for_participants',
      'in_progress',
      'reconnecting',
      'awaiting_confirmation',
      'mutually_confirmed',
      'disputed',
      'completed',
      'cancelled',
      'active',
      'ended',
      'expired'
    )),
  booked_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (booked_duration_minutes BETWEEN 60 AND 180),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  session_started_at TIMESTAMPTZ,
  session_ended_at TIMESTAMPTZ,
  total_duration_seconds INTEGER NOT NULL DEFAULT 0,
  actual_duration_seconds INTEGER DEFAULT 0,
  lawyer_confirmed_at TIMESTAMPTZ,
  citizen_confirmed_at TIMESTAMPTZ,
  lawyer_disputed_at TIMESTAMPTZ,
  citizen_disputed_at TIMESTAMPTZ,
  dispute_reason TEXT,
  ended_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing consultation_sessions
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS room_name TEXT UNIQUE;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS ended_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS session_started_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS session_ended_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS total_duration_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS actual_duration_seconds INTEGER DEFAULT 0;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS booked_duration_minutes INTEGER NOT NULL DEFAULT 60;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS lawyer_confirmed_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS citizen_confirmed_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS lawyer_disputed_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS citizen_disputed_at TIMESTAMPTZ;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS dispute_reason TEXT;
ALTER TABLE public.consultation_sessions ADD COLUMN IF NOT EXISTS ended_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL;

ALTER TABLE public.consultation_sessions DROP CONSTRAINT IF EXISTS consultation_sessions_status_check;
ALTER TABLE public.consultation_sessions ADD CONSTRAINT consultation_sessions_status_check
  CHECK (status IN (
    'pending',
    'waiting_for_participants',
    'in_progress',
    'reconnecting',
    'awaiting_confirmation',
    'mutually_confirmed',
    'disputed',
    'completed',
    'cancelled',
    'active',
    'ended',
    'expired'
  ));

CREATE INDEX IF NOT EXISTS idx_consultation_sessions_room_name
  ON public.consultation_sessions (room_name);
CREATE INDEX IF NOT EXISTS idx_consultation_sessions_status
  ON public.consultation_sessions (status);

CREATE OR REPLACE FUNCTION public.sync_consultation_session_columns()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.total_duration_seconds IS DISTINCT FROM OLD.total_duration_seconds THEN
    NEW.actual_duration_seconds := NEW.total_duration_seconds;
  END IF;
  IF NEW.started_at IS NOT NULL AND NEW.session_started_at IS NULL THEN
    NEW.session_started_at := NEW.started_at;
  END IF;
  IF NEW.ended_at IS NOT NULL THEN
    NEW.session_ended_at := NEW.ended_at;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_consultation_session_columns ON public.consultation_sessions;
CREATE TRIGGER trg_sync_consultation_session_columns
  BEFORE UPDATE ON public.consultation_sessions
  FOR EACH ROW EXECUTE FUNCTION public.sync_consultation_session_columns();

-- Participant connection state tracking
CREATE TABLE IF NOT EXISTS public.consultation_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES public.consultation_sessions (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'lawyer')),
  first_joined_at TIMESTAMPTZ,
  last_joined_at TIMESTAMPTZ,
  last_left_at TIMESTAMPTZ,
  is_connected BOOLEAN NOT NULL DEFAULT false,
  total_connected_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_consultation_participant UNIQUE (consultation_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_consultation_participants_consultation
  ON public.consultation_participants (consultation_id);
CREATE INDEX IF NOT EXISTS idx_consultation_participants_user
  ON public.consultation_participants (user_id);

DROP TRIGGER IF EXISTS consultation_participants_set_updated_at ON public.consultation_participants;
CREATE TRIGGER consultation_participants_set_updated_at
  BEFORE UPDATE ON public.consultation_participants
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

-- Webhook presence event store (Idempotent)
CREATE TABLE IF NOT EXISTS public.consultation_presence_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES public.consultation_sessions (id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  participant_role TEXT CHECK (participant_role IN ('citizen', 'lawyer', 'system')),
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'participant_joined',
      'participant_left',
      'both_connected',
      'participant_disconnected',
      'participant_reconnected',
      'consultation_ended',
      'room_started',
      'room_finished'
    )
  ),
  occurred_at TIMESTAMPTZ NOT NULL,
  provider_event_id TEXT NOT NULL UNIQUE,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consultation_presence_events_consultation
  ON public.consultation_presence_events (consultation_id, occurred_at ASC);

-- Authoritative billing segments (both participants simultaneously connected)
CREATE TABLE IF NOT EXISTS public.consultation_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  consultation_id UUID NOT NULL REFERENCES public.consultation_sessions (id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0 CHECK (duration_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_consultation_segments_consultation
  ON public.consultation_segments (consultation_id, started_at ASC);

-- Legacy presence join logs
CREATE TABLE IF NOT EXISTS public.consultation_join_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments (id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('citizen', 'lawyer')),
  event_type TEXT NOT NULL CHECK (event_type IN ('joined', 'left', 'heartbeat')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consultation_events_appt_idx
  ON public.consultation_join_events (appointment_id, created_at DESC);

-- Access check function for consultations
CREATE OR REPLACE FUNCTION public.can_access_consultation(p_consultation_id UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.consultation_sessions cs
    JOIN public.appointments a ON a.id = cs.appointment_id
    WHERE cs.id = p_consultation_id
      AND (a.citizen_id = public.current_user_id() OR a.lawyer_id = public.current_user_id())
  ) OR public.is_admin();
$$;

-- ----------------------------------------------------------------------------
-- 11. REVIEWS & RATINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL UNIQUE REFERENCES public.appointments (id) ON DELETE CASCADE,
  citizen_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  lawyer_response TEXT,
  lawyer_responded_at TIMESTAMPTZ,
  is_flagged BOOLEAN NOT NULL DEFAULT false,
  flag_reason TEXT,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  moderated_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing reviews
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS lawyer_response TEXT;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS lawyer_responded_at TIMESTAMPTZ;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS is_flagged BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS flag_reason TEXT;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS moderated_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;
ALTER TABLE public.reviews ALTER COLUMN comment DROP NOT NULL;

CREATE INDEX IF NOT EXISTS reviews_lawyer_idx ON public.reviews (lawyer_id, is_visible);

CREATE OR REPLACE FUNCTION public.recompute_lawyer_rating()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  target_id UUID := coalesce(NEW.lawyer_id, OLD.lawyer_id);
  avg_r NUMERIC(3,2);
  cnt INTEGER;
BEGIN
  SELECT round(coalesce(avg(rating), 0)::numeric, 2), count(*)::integer
  INTO avg_r, cnt
  FROM public.reviews
  WHERE lawyer_id = target_id AND is_visible = true;

  UPDATE public.lawyer_profiles
  SET rating = coalesce(avg_r, 0), review_count = coalesce(cnt, 0), updated_at = now()
  WHERE id = target_id;

  RETURN coalesce(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_recompute_lawyer_rating ON public.reviews;
CREATE TRIGGER trg_recompute_lawyer_rating
  AFTER INSERT OR UPDATE OR DELETE ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.recompute_lawyer_rating();

-- ----------------------------------------------------------------------------
-- 12. PAYMENTS & GATEWAY WEBHOOKS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments (id) ON DELETE CASCADE,
  citizen_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  lawyer_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  amount NUMERIC(10,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'PKR',
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'paid', 'failed', 'refunded', 'waived')),
  provider TEXT NOT NULL DEFAULT 'stripe',
  payment_method TEXT,
  transaction_reference TEXT,
  provider_checkout_id TEXT,
  provider_order_id TEXT,
  stripe_session_id TEXT,
  checkout_url TEXT,
  webhook_event_id TEXT,
  paid_at TIMESTAMPTZ,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Defensive column synchronization for pre-existing payments
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'PKR';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS provider TEXT NOT NULL DEFAULT 'stripe';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS transaction_reference TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS stripe_session_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS provider_checkout_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS provider_order_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS checkout_url TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS webhook_event_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS payments_appointment_idx ON public.payments (appointment_id);

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL DEFAULT 'stripe',
  event_name TEXT NOT NULL,
  event_id TEXT NOT NULL UNIQUE,
  appointment_id UUID REFERENCES public.appointments (id) ON DELETE SET NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed BOOLEAN NOT NULL DEFAULT false,
  processing_error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_webhook_events_appt_idx
  ON public.payment_webhook_events (appointment_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 13. MESSAGING, COLLABORATION & SUPPORT
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointment_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL REFERENCES public.appointments (id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('citizen', 'lawyer', 'admin')),
  message TEXT NOT NULL,
  content TEXT,
  attachment_name TEXT,
  attachment_url TEXT,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.appointment_messages ADD COLUMN IF NOT EXISTS content TEXT;

CREATE INDEX IF NOT EXISTS appointment_messages_appt_idx
  ON public.appointment_messages (appointment_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'citizen' CHECK (role IN ('citizen', 'lawyer')),
  category TEXT NOT NULL DEFAULT 'technical',
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  message TEXT,
  priority TEXT NOT NULL DEFAULT 'normal',
  appointment_id UUID REFERENCES public.appointments (id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  admin_response TEXT,
  responded_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_tickets_user_idx ON public.support_tickets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx ON public.support_tickets (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.citizen_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'text/plain',
  file_size INTEGER NOT NULL DEFAULT 0,
  storage_path TEXT,
  extracted_text TEXT NOT NULL DEFAULT '',
  summary TEXT,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('processing', 'ready', 'failed')),
  appointment_id UUID REFERENCES public.appointments (id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS citizen_files_citizen_idx ON public.citizen_files (citizen_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.citizen_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  citizen_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'legal_notice',
  template_type TEXT NOT NULL DEFAULT 'legal_notice',
  form_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  generated_content TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'generated',
  file_url TEXT NOT NULL DEFAULT '',
  file_size_bytes BIGINT,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS citizen_documents_idx ON public.citizen_documents (citizen_id);

CREATE TABLE IF NOT EXISTS public.saved_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  resource_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, resource_id)
);

CREATE INDEX IF NOT EXISTS saved_resources_user_idx ON public.saved_resources (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_idx ON public.notifications (user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.email_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  direction TEXT NOT NULL DEFAULT 'outbound' CHECK (direction IN ('outbound', 'inbound')),
  from_email TEXT NOT NULL,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body_text TEXT,
  body_html TEXT,
  notification_type TEXT DEFAULT 'general',
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('queued', 'sent', 'failed', 'received', 'read')),
  error_message TEXT,
  message_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_notification_logs_created_idx ON public.email_notification_logs (created_at DESC);

-- ----------------------------------------------------------------------------
-- 14. STATUTORY RAG KNOWLEDGE BASE & AI CONFIGURATION
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.legal_resources (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  reading_time TEXT DEFAULT '5 min read',
  summary TEXT NOT NULL,
  content TEXT NOT NULL,
  jurisdiction TEXT DEFAULT 'Federal (Pakistan)',
  updated_date TEXT DEFAULT '2026',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ----------------------------------------------------------------------------
-- 15. FBR ACTIVE TAXPAYERS LIST (ATL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.filer_datasets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL DEFAULT 'csv',
  tax_year TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Federal Board of Revenue (FBR)',
  effective_date DATE NOT NULL,
  record_count INTEGER NOT NULL DEFAULT 0,
  filer_count INTEGER NOT NULL DEFAULT 0,
  non_filer_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('processing', 'ready', 'active', 'archived', 'failed')),
  storage_path TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  uploaded_by UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  activated_at TIMESTAMPTZ
);

-- Defensive column synchronization for pre-existing filer_datasets
ALTER TABLE public.filer_datasets ADD COLUMN IF NOT EXISTS file_type TEXT NOT NULL DEFAULT 'csv';
ALTER TABLE public.filer_datasets ADD COLUMN IF NOT EXISTS filer_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.filer_datasets ADD COLUMN IF NOT EXISTS non_filer_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.filer_datasets ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS public.filer_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id UUID NOT NULL REFERENCES public.filer_datasets (id) ON DELETE CASCADE,
  cnic_normalized TEXT NOT NULL,
  full_name TEXT,
  business_name TEXT,
  city TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inoperative', 'suspended')),
  tax_year TEXT,
  source TEXT,
  effective_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS filer_records_cnic_idx ON public.filer_records (cnic_normalized);
CREATE INDEX IF NOT EXISTS filer_records_dataset_status_idx ON public.filer_records (dataset_id, status);

-- ----------------------------------------------------------------------------
-- 16. ADMIN AUDITING & LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles (id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  old_values JSONB,
  new_values JSONB,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address INET,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_audit_logs ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Legacy/sync video consultations table used by consultation service & video leave route
CREATE TABLE IF NOT EXISTS public.video_consultations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id UUID NOT NULL UNIQUE REFERENCES public.appointments (id) ON DELETE CASCADE,
  room_name TEXT,
  citizen_joined_at TIMESTAMPTZ,
  lawyer_joined_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS video_consultations_appointment_idx
  ON public.video_consultations (appointment_id);

CREATE INDEX IF NOT EXISTS admin_audit_logs_idx ON public.admin_audit_logs (admin_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 17. CORE STORED PROCEDURES & BUSINESS LOGIC
-- ----------------------------------------------------------------------------

-- FBR Active Taxpayer Status Lookup
CREATE OR REPLACE FUNCTION public.lookup_active_filer_status(p_cnic TEXT)
RETURNS TABLE (
  found BOOLEAN,
  status TEXT,
  tax_year TEXT,
  source TEXT,
  effective_date DATE,
  dataset_name TEXT,
  dataset_uploaded_at TIMESTAMPTZ
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dataset public.filer_datasets%ROWTYPE;
  v_record public.filer_records%ROWTYPE;
  v_clean_cnic TEXT;
BEGIN
  v_clean_cnic := regexp_replace(coalesce(p_cnic, ''), '[^0-9]', '', 'g');

  IF length(v_clean_cnic) <> 13 THEN
    RETURN QUERY SELECT false, null::text, null::text, null::text, null::date, null::text, null::timestamptz;
    RETURN;
  END IF;

  SELECT * INTO v_dataset FROM public.filer_datasets
  WHERE filer_datasets.status = 'active'
  ORDER BY activated_at DESC NULLS LAST LIMIT 1;

  IF v_dataset.id IS NULL THEN
    RETURN QUERY SELECT false, null::text, null::text, null::text, null::date, null::text, null::timestamptz;
    RETURN;
  END IF;

  SELECT * INTO v_record
  FROM public.filer_records
  WHERE dataset_id = v_dataset.id AND cnic_normalized = v_clean_cnic
  LIMIT 1;

  IF v_record.id IS NOT NULL THEN
    RETURN QUERY SELECT
      true,
      v_record.status,
      coalesce(v_record.tax_year, v_dataset.tax_year),
      coalesce(v_record.source, v_dataset.source),
      coalesce(v_record.effective_date, v_dataset.effective_date),
      v_dataset.file_name,
      v_dataset.uploaded_at;
  ELSE
    RETURN QUERY SELECT
      false,
      null::text,
      v_dataset.tax_year,
      v_dataset.source,
      v_dataset.effective_date,
      v_dataset.file_name,
      v_dataset.uploaded_at;
  END IF;
END;
$$;

-- RAG Semantic Chunk Matcher

-- PostGIS Nearby Verified Lawyers Finder
CREATE OR REPLACE FUNCTION public.find_nearby_lawyers(
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_radius_km DOUBLE PRECISION DEFAULT 50,
  p_specialization TEXT DEFAULT NULL,
  p_city TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  full_name TEXT,
  avatar_url TEXT,
  professional_title TEXT,
  bio TEXT,
  primary_specialization TEXT,
  specializations TEXT[],
  years_of_experience INTEGER,
  city TEXT,
  area TEXT,
  office_name TEXT,
  office_address TEXT,
  consultation_fee NUMERIC,
  consultation_duration INTEGER,
  offers_in_person BOOLEAN,
  offers_video BOOLEAN,
  offers_phone BOOLEAN,
  rating NUMERIC,
  review_count INTEGER,
  verification_status TEXT,
  distance_km DOUBLE PRECISION
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  user_point extensions.geography;
BEGIN
  user_point := extensions.st_setsrid(extensions.st_makepoint(p_longitude, p_latitude), 4326)::extensions.geography;
  RETURN QUERY
  SELECT
    lp.id,
    p.full_name,
    p.avatar_url,
    lp.professional_title,
    lp.bio,
    lp.primary_specialization,
    lp.specializations,
    lp.years_of_experience,
    lp.city,
    lp.area,
    lp.office_name,
    lp.office_address,
    lp.consultation_fee,
    lp.consultation_duration,
    lp.offers_in_person,
    lp.offers_video,
    lp.offers_phone,
    lp.rating,
    lp.review_count,
    lp.verification_status,
    round((extensions.st_distance(lp.office_location, user_point) / 1000.0)::numeric, 1)::double precision
  FROM public.lawyer_profiles lp
  JOIN public.profiles p ON p.id = lp.id
  WHERE lp.is_published = true
    AND lp.verification_status = 'verified'
    AND p.is_active = true
    AND (p_city IS NULL OR lower(lp.city) = lower(p_city))
    AND (p_specialization IS NULL OR lower(lp.primary_specialization) = lower(p_specialization) OR p_specialization = any(lp.specializations))
    AND lp.office_location IS NOT NULL
    AND extensions.st_dwithin(lp.office_location, user_point, p_radius_km * 1000)
  ORDER BY extensions.st_distance(lp.office_location, user_point) ASC;
END;
$$;

-- Server-Side Fee Calculator
CREATE OR REPLACE FUNCTION public.calculate_appointment_fees(p_consultation_fee NUMERIC)
RETURNS TABLE (
  consultation_fee NUMERIC,
  platform_fee NUMERIC,
  platform_fee_type TEXT,
  tax_amount NUMERIC,
  total_amount NUMERIC,
  lawyer_receivable NUMERIC
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_fee_type TEXT;
  v_fee_value NUMERIC;
  v_tax_pct NUMERIC;
  v_platform_fee NUMERIC;
  v_tax_amount NUMERIC;
  v_total NUMERIC;
BEGIN
  SELECT value INTO v_fee_type FROM public.platform_settings WHERE key = 'platform_fee_type';
  SELECT value::numeric INTO v_fee_value FROM public.platform_settings WHERE key = 'platform_fee_value';
  SELECT value::numeric INTO v_tax_pct FROM public.platform_settings WHERE key = 'tax_percentage';

  v_fee_type := coalesce(v_fee_type, 'percentage');
  v_fee_value := coalesce(v_fee_value, 10);
  v_tax_pct := coalesce(v_tax_pct, 0);

  IF v_fee_type = 'percentage' THEN
    v_platform_fee := round(p_consultation_fee * v_fee_value / 100, 2);
  ELSE
    v_platform_fee := v_fee_value;
  END IF;

  v_tax_amount := round(v_platform_fee * v_tax_pct / 100, 2);
  v_total := p_consultation_fee + v_platform_fee + v_tax_amount;

  RETURN QUERY SELECT p_consultation_fee, v_platform_fee, v_fee_type, v_tax_amount, v_total, p_consultation_fee;
END;
$$;

-- Atomic Appointment Booking with Time-Range Overlap Lock & Duration Proration
CREATE OR REPLACE FUNCTION public.create_appointment_atomic(
  p_citizen_id UUID,
  p_lawyer_id UUID,
  p_appointment_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_consultation_type TEXT,
  p_legal_category TEXT,
  p_subject TEXT,
  p_description TEXT,
  p_citizen_notes TEXT,
  p_citizen_ip INET DEFAULT NULL,
  p_duration_minutes INTEGER DEFAULT 60
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_caller_id UUID := public.current_user_id();
  v_lawyer RECORD;
  v_fees RECORD;
  v_appointment_id UUID;
  v_agr_ver TEXT; v_can_ver TEXT; v_ref_ver TEXT;
  v_base_fee NUMERIC(10,2) := 0;
  v_prorated_fee NUMERIC(10,2) := 0;
  v_consultation_fee NUMERIC(10,2) := 0;
  v_platform_fee NUMERIC(10,2) := 0;
  v_platform_fee_type TEXT := 'percentage';
  v_tax_amount NUMERIC(10,2) := 0;
  v_total_amount NUMERIC(10,2) := 0;
  v_lawyer_receivable NUMERIC(10,2) := 0;
  v_payment_status TEXT := 'unpaid';
  v_settlement_status TEXT := 'pending';
BEGIN
  IF v_caller_id != p_citizen_id THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_caller_id AND role = 'citizen') THEN
    RAISE EXCEPTION 'Only citizens can book appointments'; END IF;

  SELECT lp.consultation_fee, lp.consultation_duration, p.full_name INTO v_lawyer
  FROM public.lawyer_profiles lp JOIN public.profiles p ON p.id = lp.id
  WHERE lp.id = p_lawyer_id AND lp.is_published = true
    AND lp.verification_status = 'verified' AND p.is_active = true;
  IF NOT FOUND THEN RAISE EXCEPTION 'Lawyer not found or not available for booking'; END IF;

  IF p_consultation_type NOT IN ('in_person', 'video', 'phone') THEN
    RAISE EXCEPTION 'Invalid consultation type'; END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes < 60 OR p_duration_minutes > 180 THEN
    RAISE EXCEPTION 'Consultation duration must be between 60 and 180 minutes'; END IF;

  -- Advisory lock on lawyer + date to prevent concurrent overlapping bookings
  PERFORM pg_advisory_xact_lock(hashtext(p_lawyer_id::text || p_appointment_date::text));

  -- Time slot overlap validation
  IF EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.lawyer_id = p_lawyer_id
      AND a.appointment_date = p_appointment_date
      AND a.status IN ('pending', 'confirmed')
      AND a.start_time < p_end_time
      AND a.end_time > p_start_time
  ) THEN
    RAISE EXCEPTION 'This time slot overlaps with an existing consultation. Please select another slot.';
  END IF;

  -- Fee calculation
  IF p_consultation_type = 'in_person' THEN
    v_consultation_fee := 0;
    v_platform_fee := 0;
    v_platform_fee_type := 'percentage';
    v_tax_amount := 0;
    v_total_amount := 0;
    v_lawyer_receivable := 0;
    v_payment_status := 'waived';
    v_settlement_status := 'waived';
  ELSE
    v_base_fee := COALESCE(v_lawyer.consultation_fee, 3000);
    v_prorated_fee := ROUND((v_base_fee * p_duration_minutes) / 60.0, 2);
    SELECT * INTO v_fees FROM public.calculate_appointment_fees(v_prorated_fee);
    v_consultation_fee := v_fees.consultation_fee;
    v_platform_fee := v_fees.platform_fee;
    v_platform_fee_type := v_fees.platform_fee_type;
    v_tax_amount := v_fees.tax_amount;
    v_total_amount := v_fees.total_amount;
    v_lawyer_receivable := v_fees.lawyer_receivable;
    v_payment_status := 'unpaid';
    v_settlement_status := 'pending';
  END IF;

  INSERT INTO public.appointments (
    citizen_id, lawyer_id, appointment_date, start_time, end_time,
    consultation_type, legal_category, subject, description, citizen_notes,
    consultation_fee, platform_fee, platform_fee_type, tax_amount,
    total_amount, lawyer_receivable, status, payment_status,
    duration_minutes, settlement_status
  ) VALUES (
    p_citizen_id, p_lawyer_id, p_appointment_date, p_start_time, p_end_time,
    p_consultation_type, p_legal_category, p_subject, p_description, p_citizen_notes,
    v_consultation_fee, v_platform_fee, v_platform_fee_type, v_tax_amount,
    v_total_amount, v_lawyer_receivable, 'pending', v_payment_status,
    p_duration_minutes, v_settlement_status
  ) RETURNING id INTO v_appointment_id;

  SELECT value INTO v_agr_ver FROM public.platform_settings WHERE key = 'consultation_agreement_version';
  SELECT value INTO v_can_ver FROM public.platform_settings WHERE key = 'cancellation_policy_version';
  SELECT value INTO v_ref_ver FROM public.platform_settings WHERE key = 'refund_policy_version';

  INSERT INTO public.appointment_agreements (
    appointment_id, agreement_version, cancellation_policy_version, refund_policy_version,
    consultation_fee, platform_fee, platform_fee_type, tax_amount, total_amount, lawyer_receivable,
    citizen_accepted_at, citizen_ip_address
  ) VALUES (
    v_appointment_id, coalesce(v_agr_ver,'1.0'), coalesce(v_can_ver,'1.0'), coalesce(v_ref_ver,'1.0'),
    v_consultation_fee, v_platform_fee, v_platform_fee_type,
    v_tax_amount, v_total_amount, v_lawyer_receivable, now(), p_citizen_ip
  );

  INSERT INTO public.notifications (user_id, type, title, message, metadata) VALUES
  (p_citizen_id, 'appointment_booked', 'Consultation Booking Submitted',
    'Your consultation request has been submitted and is awaiting advocate confirmation.',
    jsonb_build_object('appointment_id', v_appointment_id, 'lawyer_id', p_lawyer_id));

  INSERT INTO public.notifications (user_id, type, title, message, metadata) VALUES
  (p_lawyer_id, 'appointment_request', 'New Consultation Request',
    format('A citizen has requested a %s consultation (%s mins) on %s at %s.',
      replace(p_consultation_type, '_', ' '), p_duration_minutes, p_appointment_date, p_start_time),
    jsonb_build_object('appointment_id', v_appointment_id, 'citizen_id', p_citizen_id));

  RETURN jsonb_build_object(
    'success', true,
    'appointment_id', v_appointment_id,
    'consultation_fee', v_consultation_fee,
    'platform_fee', v_platform_fee,
    'tax_amount', v_tax_amount,
    'total_amount', v_total_amount,
    'duration_minutes', p_duration_minutes,
    'payment_status', v_payment_status
  );

EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'This time slot is no longer available. Please select another slot.';
END;
$$;



-- Admin: Lawyer Verification Reviewer
CREATE OR REPLACE FUNCTION public.admin_update_lawyer_verification(
  p_lawyer_id UUID,
  p_status TEXT,
  p_admin_note TEXT DEFAULT NULL,
  p_lawyer_visible_note TEXT DEFAULT NULL
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_admin_id UUID := public.current_user_id();
  v_verification_id UUID;
  v_old_status TEXT;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Unauthorized: admin access required'; END IF;
  IF p_status NOT IN ('pending', 'verified', 'needs_info', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Invalid verification status: %', p_status; END IF;

  SELECT id, status INTO v_verification_id, v_old_status FROM public.lawyer_verifications
  WHERE lawyer_id = p_lawyer_id ORDER BY created_at DESC LIMIT 1;

  IF v_verification_id IS NULL THEN
    IF p_status = 'verified' THEN
      INSERT INTO public.lawyer_verifications (lawyer_id, bar_council, license_number, status, admin_note, lawyer_visible_note, reviewed_by, reviewed_at)
      VALUES (p_lawyer_id, 'N/A', 'N/A', p_status, p_admin_note, p_lawyer_visible_note, v_admin_id, now())
      RETURNING id INTO v_verification_id;
    ELSE RAISE EXCEPTION 'No verification submission found for this lawyer'; END IF;
  ELSE
    UPDATE public.lawyer_verifications SET
      status = p_status,
      admin_note = coalesce(p_admin_note, admin_note),
      lawyer_visible_note = coalesce(p_lawyer_visible_note, lawyer_visible_note),
      reviewed_by = v_admin_id,
      reviewed_at = now(),
      updated_at = now()
    WHERE id = v_verification_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values)
  VALUES (v_admin_id, 'update_verification_status', 'lawyer_verification', v_verification_id::text,
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_status, 'admin_note', p_admin_note));

  RETURN jsonb_build_object('success', true, 'verification_id', v_verification_id, 'new_status', p_status);
END;
$$;



-- Admin: Platform Settings Updater
CREATE OR REPLACE FUNCTION public.admin_update_platform_setting(p_key TEXT, p_value TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Unauthorized: admin access required'; END IF;
  INSERT INTO public.admin_audit_logs (admin_id, action, entity_type, entity_id, old_values, new_values)
  SELECT public.current_user_id(), 'update_platform_setting', 'platform_settings', p_key,
    jsonb_build_object('value', value), jsonb_build_object('value', p_value)
  FROM public.platform_settings WHERE key = p_key;

  UPDATE public.platform_settings SET value = p_value, updated_by = public.current_user_id(), updated_at = now()
  WHERE key = p_key;
END;
$$;



-- Admin: AI Settings Updater




-- ----------------------------------------------------------------------------
-- 22. SEED DATA (SETTINGS, STATUTORY GUIDES & DEFAULT ADMIN)
-- ----------------------------------------------------------------------------

-- Default Platform Settings
INSERT INTO public.platform_settings (key, value, description) VALUES
  ('platform_fee_type', 'percentage', 'Commission calculation model (percentage or fixed)'),
  ('platform_fee_value', '10', 'Platform fee value (10% or fixed PKR)'),
  ('tax_percentage', '0', 'Sales tax on services percentage (SST / PRA)'),
  ('consultation_agreement_version', '1.0', 'Active consultation terms agreement version'),
  ('cancellation_policy_version', '1.0', 'Active consultation cancellation policy version'),
  ('refund_policy_version', '1.0', 'Active consultation refund policy version'),
  ('smtp_enabled', 'false', 'Enable outbound SMTP email notifications'),
  ('smtp_host', 'smtp.gmail.com', 'SMTP Server Host'),
  ('smtp_port', '587', 'SMTP Server Port (587 for STARTTLS, 465 for SSL)'),
  ('smtp_secure', 'false', 'Use direct SSL/TLS on port 465'),
  ('smtp_user', '', 'SMTP Auth Username / Email'),
  ('smtp_pass', '', 'SMTP Auth Password / App Password'),
  ('smtp_from_email', 'notifications@legalease.pk', 'Sender email address'),
  ('smtp_from_name', 'LegalEase Notifications', 'Sender display name'),
  ('imap_enabled', 'false', 'Enable inbound IMAP email fetching'),
  ('imap_host', 'imap.gmail.com', 'IMAP Server Host'),
  ('imap_port', '993', 'IMAP SSL Port'),
  ('imap_user', '', 'IMAP Username / Email'),
  ('imap_pass', '', 'IMAP Password / App Password'),
  ('lemonsqueezy_enabled', 'true', 'Enable Stripe Sandbox payment gateway'),
  ('lemonsqueezy_store_id', '', 'Stripe Sandbox Store ID'),
  ('lemonsqueezy_variant_id', '', 'Stripe Sandbox Product Variant ID for consultations'),
  ('lemonsqueezy_test_mode', 'true', 'Use Stripe Sandbox Test Mode for checkouts')
ON CONFLICT (key) DO NOTHING;


-- Seed Statutory Legal Resources
INSERT INTO public.legal_resources (id, slug, title, category, reading_time, summary, content, jurisdiction, updated_date)
VALUES
(
  'know-your-rights-detention', 'know-your-rights-detention',
  'Know Your Rights: Police Detention & Arrest in Pakistan', 'Know Your Rights', '6 min read',
  'What police can and cannot do under the Code of Criminal Procedure (CrPC), what to say, and how to exercise your constitutional right to counsel.',
  '## Constitutional Guarantees Under Article 10
Under Article 10 of the Constitution of the Islamic Republic of Pakistan (1973), no person who is arrested shall be detained in custody without being informed, as soon as may be, of the grounds for such arrest, nor shall he be denied the right to consult and be defended by a legal practitioner of his choice.

### 24-Hour Production Before a Magistrate
Section 61 of the Code of Criminal Procedure (CrPC) explicitly prohibits police officers from detaining any arrested person without a warrant for a longer period than under all circumstances of the case is reasonable, and such period shall not, in the absence of a special order of a Magistrate under Section 167, exceed twenty-four hours exclusive of the time necessary for the journey from the place of arrest to the Magistrate''s Court.

### What To Do If Detained
1. **Remain calm and ask for grounds of arrest**: You have the legal right to know why you are being detained.
2. **Request to contact your family or lawyer**: Inform officers immediately of your request for counsel.
3. **Do not sign blank papers**: Never sign or thumbprint any blank or written confession under coercion.',
  'Federal (CrPC & Constitution)', '2026'
),
(
  'understand-an-employment-contract', 'understand-an-employment-contract',
  'How to Read an Employment Contract in Pakistan', 'Guides', '8 min read',
  'A plain-language walkthrough of employment contracts under Pakistani labour law: notice periods, probation, severance, and non-compete enforceability.',
  '## Key Provisions in Pakistani Employment Agreements
Under the Industrial and Commercial Employment (Standing Orders) Ordinance, 1968:

### Probation and Confirmation
- Standard probationary periods generally range from 1 to 3 months.
- A workman who successfully completes probation cannot be dismissed arbitrarily without written notice.

### Termination and Notice Periods
- Permanent employees are entitled to one month''s written notice or wages in lieu of notice.

### Non-Compete Clauses
Under Section 27 of the Contract Act, 1872, post-employment non-compete clauses are widely held unenforceable.',
  'Provincial & Federal Labour Enactments', '2026'
),
(
  'tenancy-agreement-checklist', 'tenancy-agreement-checklist',
  'Tenancy Agreement Checklist & Tenant Rights', 'Templates', '5 min read',
  'Crucial clauses to verify under the Sindh Rented Premises Ordinance / Punjab Rented Premises Act before signing a lease.',
  '## Mandatory Elements of a Valid Tenancy Agreement

### Key Checklist Items
1. **Clear Identification of Premises**: Address, floor, fixtures, and utility meters.
2. **Tenure and Expiry Date**: Explicit start and end date.
3. **Rent Amount and Mode of Payment**: Bank transfer or written stamped receipt.
4. **Security Deposit / Advance**: The amount must be clearly recorded.
5. **Subletting Prohibitions**: Without explicit written consent, subletting is ground for eviction.',
  'Provincial Rent Laws', '2026'
),
(
  'consumer-complaint-process', 'consumer-complaint-process',
  'The Consumer Complaint Process in Pakistan', 'Guides', '7 min read',
  'How provincial consumer courts function, legal notices required before filing, and how to claim damages.',
  '## Consumer Rights Protection
Under provincial legislation (e.g. Sindh Consumer Protection Act 2014, Punjab Consumer Protection Act 2005):

### Step 1: Legal Notice
Before approaching the Consumer Court, a consumer must serve a 15-day written notice specifying the defect.

### Step 2: Filing Before the Consumer Court
If the vendor fails to redress within 15 days, a petition can be filed before the District Consumer Court.',
  'Provincial Consumer Protection Laws', '2026'
),
(
  'bail-understanding-process', 'bail-understanding-process',
  'Understanding Bail: Pre-Arrest and Post-Arrest in Pakistan', 'Know Your Rights', '7 min read',
  'The difference between protective bail, pre-arrest bail (Section 498 CrPC), and regular bail (Section 497 CrPC).',
  '## Categories of Bail under Pakistani Law

### 1. Pre-Arrest Bail (Section 498 CrPC)
Sought when a citizen has genuine apprehension of arrest. The applicant must show tangible risk of imminent arrest.

### 2. Post-Arrest Bail (Section 497 CrPC)
- **Bailable Offenses**: Bail is a matter of statutory right.
- **Non-Bailable Offenses**: Bail is discretionary.',
  'Code of Criminal Procedure (CrPC 1898)', '2026'
),
(
  'family-law-basics', 'family-law-basics',
  'Family Law Basics: Khula, Talaq, Maintenance & Custody', 'Guides', '9 min read',
  'Procedural guide covering the Dissolution of Muslim Marriages Act 1939, Family Courts Act 1964, and Guardian and Wards Act 1890.',
  '## Key Rights in Family Matters

### Dissolution of Marriage (Khula)
A Muslim wife can seek dissolution through Khula if she cannot live with her husband within the limits ordained by Allah.

### Child Maintenance (Nafaqah)
The father has an absolute, non-waivable legal duty to provide financial maintenance for his minor children.

### Custody (Hizanat) vs Guardianship (Wilayat)
Under the Guardian and Wards Act 1890, the paramount consideration is always the **welfare of the minor**.',
  'Muslim Family Laws Ordinance 1961 & Family Courts Act 1964', '2026'
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  summary = EXCLUDED.summary,
  content = EXCLUDED.content,
  category = EXCLUDED.category,
  reading_time = EXCLUDED.reading_time,
  updated_date = EXCLUDED.updated_date;

-- Seed Default Platform Administrator Account
DROP TRIGGER IF EXISTS profiles_prevent_role_change ON public.profiles;

DO $$
DECLARE
  v_admin_id UUID := 'a0000000-0000-0000-0000-000000000001'::uuid;
  v_admin_email TEXT := 'admin@legalease.pk';
  v_admin_password TEXT := 'Admin@123456';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE lower(email) = lower(v_admin_email)) THEN
    INSERT INTO public.users (
      id, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at
    ) VALUES (
      v_admin_id,
      v_admin_email,
      extensions.crypt(v_admin_password, extensions.gen_salt('bf')),
      now(),
      '{"full_name":"Platform Administrator","role":"admin"}'::jsonb,
      now(),
      now()
    );
  ELSE
    SELECT id INTO v_admin_id FROM public.users WHERE lower(email) = lower(v_admin_email);
    UPDATE public.users
    SET encrypted_password = extensions.crypt(v_admin_password, extensions.gen_salt('bf')),
        email_confirmed_at = coalesce(email_confirmed_at, now()),
        raw_user_meta_data = '{"full_name":"Platform Administrator","role":"admin"}'::jsonb,
        updated_at = now()
    WHERE id = v_admin_id;
  END IF;

  INSERT INTO public.profiles (id, role, full_name, email, created_at, updated_at)
  VALUES (v_admin_id, 'admin', 'Platform Administrator', v_admin_email, now(), now())
  ON CONFLICT (id) DO UPDATE SET
    role = 'admin',
    full_name = 'Platform Administrator',
    email = v_admin_email,
    updated_at = now();
END $$;

DROP TRIGGER IF EXISTS profiles_prevent_role_change ON public.profiles;
CREATE TRIGGER profiles_prevent_role_change
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_role_change();

-- Default AI Recommendation Settings

-- ----------------------------------------------------------------------------
-- 18. AUTOMATIC FBR ATL SYNCHRONIZATION (FILER / NON-FILER / UNKNOWN)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.taxpayers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  taxpayer_identifier TEXT NOT NULL UNIQUE,
  taxpayer_name TEXT,
  taxpayer_type TEXT NOT NULL DEFAULT 'UNKNOWN'
    CHECK (taxpayer_type IN ('INDIVIDUAL', 'COMPANY', 'AOP', 'UNKNOWN')),
  tax_status TEXT NOT NULL DEFAULT 'UNKNOWN'
    CHECK (tax_status IN ('FILER', 'NON_FILER', 'UNKNOWN')),
  source TEXT NOT NULL DEFAULT 'FBR_ATL'
    CHECK (source IN ('FBR_ATL', 'FBR_VERIFICATION')),
  tax_year TEXT,
  last_verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS taxpayers_identifier_idx ON public.taxpayers (taxpayer_identifier);
CREATE INDEX IF NOT EXISTS taxpayers_status_idx ON public.taxpayers (tax_status);
CREATE INDEX IF NOT EXISTS taxpayers_source_idx ON public.taxpayers (source);

CREATE TABLE IF NOT EXISTS public.atl_sync_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'IN_PROGRESS'
    CHECK (status IN ('SUCCESS', 'FAILED', 'IN_PROGRESS')),
  total_downloaded INTEGER NOT NULL DEFAULT 0,
  total_processed INTEGER NOT NULL DEFAULT 0,
  total_inserted INTEGER NOT NULL DEFAULT 0,
  total_updated INTEGER NOT NULL DEFAULT 0,
  total_removed INTEGER NOT NULL DEFAULT 0,
  source_url TEXT,
  file_hash TEXT,
  error_message TEXT,
  triggered_by TEXT DEFAULT 'scheduler',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS atl_sync_logs_started_idx ON public.atl_sync_logs (started_at DESC);

CREATE TABLE IF NOT EXISTS public.atl_sync_metadata (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_successful_sync TIMESTAMPTZ,
  next_scheduled_sync TIMESTAMPTZ,
  latest_source_update TIMESTAMPTZ,
  total_filers INTEGER NOT NULL DEFAULT 0,
  total_non_filers INTEGER NOT NULL DEFAULT 0,
  total_unknown INTEGER NOT NULL DEFAULT 0,
  sync_status TEXT NOT NULL DEFAULT 'IDLE'
    CHECK (sync_status IN ('IDLE', 'IN_PROGRESS', 'SUCCESS', 'FAILED')),
  last_file_hash TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- ============================================================================
-- RAG LEGAL KNOWLEDGE BASE & CITIZEN CHAT (OpenRouter + pgvector)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.rag_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_path TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'legislation',
  year INTEGER,
  page_count INTEGER NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rag_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.rag_documents (id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  page_number INTEGER,
  section_heading TEXT,
  content TEXT NOT NULL,
  embedding extensions.vector(768) NOT NULL,
  search_tsv tsvector GENERATED ALWAYS AS (
    to_tsvector('english', coalesce(section_heading, '') || ' ' || content)
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rag_chunks_doc_idx ON public.rag_chunks (document_id);
CREATE INDEX IF NOT EXISTS rag_chunks_tsv_idx ON public.rag_chunks USING gin (search_tsv);
CREATE INDEX IF NOT EXISTS rag_chunks_embedding_hnsw_idx
  ON public.rag_chunks
  USING hnsw (embedding extensions.vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

CREATE TABLE IF NOT EXISTS public.rag_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT 'New Legal Chat',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rag_conversations_user_idx
  ON public.rag_conversations (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS public.rag_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES public.rag_conversations (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  recommendations JSONB,
  model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rag_messages_conv_idx
  ON public.rag_messages (conversation_id, created_at ASC);

INSERT INTO public.platform_settings (key, value, description)
VALUES
  ('openrouter_api_key', '', 'OpenRouter API key for citizen RAG legal chat'),
  ('openrouter_model_id', 'google/gemini-2.0-flash-exp:free', 'OpenRouter model ID for citizen RAG legal chat')
ON CONFLICT (key) DO NOTHING;
