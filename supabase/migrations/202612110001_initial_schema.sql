-- Migration 001: Initial Dialektos schema, enums, tables, indexes, and overview view

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- Domain enums
CREATE TYPE public.user_role AS ENUM ('admin', 'ops', 'teacher', 'learner');
CREATE TYPE public.cefr_level AS ENUM ('A1', 'A2', 'B1', 'B2', 'C1', 'C2');
CREATE TYPE public.learner_status AS ENUM ('active', 'paused', 'churn');
CREATE TYPE public.teacher_status AS ENUM ('active', 'churn');
CREATE TYPE public.subscription_status AS ENUM ('active', 'paused', 'cancelled', 'expired');
CREATE TYPE public.subscription_kind AS ENUM ('enrollment', 'renewal', 'completion');
CREATE TYPE public.payment_mode AS ENUM ('full', 'installment');
CREATE TYPE public.payment_method_type AS ENUM ('Cash', 'OM', 'MoMo', 'Wave', 'Djamo');
CREATE TYPE public.learner_event_type AS ENUM (
  'status_change',
  'level_change',
  'plan_change',
  'renewal',
  'completion',
  'note'
);

-- 1. Profiles (linked to Supabase Auth users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT '',
  email text NOT NULL CHECK (email = lower(trim(email))),
  role public.user_role NOT NULL DEFAULT 'learner',
  job_title text NOT NULL DEFAULT '',
  avatar_url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX profiles_email_lower_idx ON public.profiles (lower(email));

-- 2. Subscription Plans (FCFA / XOF)
CREATE TABLE public.plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price_fcfa bigint NOT NULL CHECK (price_fcfa >= 0),
  currency text NOT NULL DEFAULT 'XOF',
  billing_period_days integer NOT NULL DEFAULT 30 CHECK (billing_period_days BETWEEN 1 AND 730),
  calls_per_month integer NOT NULL DEFAULT 4 CHECK (calls_per_month BETWEEN 1 AND 100),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Teachers
CREATE TABLE public.teachers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text NOT NULL CHECK (email = lower(trim(email))),
  phone_country_code text NOT NULL CHECK (phone_country_code ~ '^\+\d{1,4}$'),
  phone_number text NOT NULL,
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  classes_taught public.cefr_level[] NOT NULL DEFAULT '{}'::public.cefr_level[],
  specialties text[] NOT NULL DEFAULT '{}'::text[],
  status public.teacher_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX teachers_email_lower_idx ON public.teachers (lower(email));
CREATE INDEX teachers_status_idx ON public.teachers (status);
CREATE INDEX teachers_classes_taught_gin_idx ON public.teachers USING gin (classes_taught);
CREATE INDEX teachers_full_name_trgm_idx ON public.teachers USING gin (full_name extensions.gin_trgm_ops);
CREATE INDEX teachers_email_trgm_idx ON public.teachers USING gin (email extensions.gin_trgm_ops);

-- 4. Teacher Payment Methods (normalized)
CREATE TABLE public.teacher_payment_methods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
  method public.payment_method_type NOT NULL,
  phone_number text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_id, method)
);

CREATE INDEX teacher_payment_methods_teacher_id_idx ON public.teacher_payment_methods (teacher_id);

-- 5. Learners
CREATE TABLE public.learners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL,
  email text NOT NULL CHECK (email = lower(trim(email))),
  company_name text,
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  english_level public.cefr_level NOT NULL,
  status public.learner_status NOT NULL DEFAULT 'active',
  teacher_id uuid REFERENCES public.teachers(id) ON DELETE SET NULL,
  enrolled_at date NOT NULL DEFAULT ((now() AT TIME ZONE 'Europe/Paris')::date),
  notes text NOT NULL DEFAULT '',
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX learners_email_lower_idx ON public.learners (lower(email));
CREATE INDEX learners_teacher_id_idx ON public.learners (teacher_id);
CREATE INDEX learners_created_by_idx ON public.learners (created_by);
CREATE INDEX learners_status_name_idx ON public.learners (status, full_name);
CREATE INDEX learners_level_idx ON public.learners (english_level);
CREATE INDEX learners_country_idx ON public.learners (country_code);
CREATE INDEX learners_full_name_trgm_idx ON public.learners USING gin (full_name extensions.gin_trgm_ops);
CREATE INDEX learners_email_trgm_idx ON public.learners USING gin (email extensions.gin_trgm_ops);
CREATE INDEX learners_company_trgm_idx ON public.learners USING gin (company_name extensions.gin_trgm_ops);

-- 6. Subscriptions & Financial Ledger (supports full & 2-installment completions)
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES public.plans(id) ON DELETE RESTRICT,
  kind public.subscription_kind NOT NULL,
  payment_mode public.payment_mode NOT NULL DEFAULT 'full',
  amount_fcfa bigint NOT NULL CHECK (amount_fcfa >= 0),
  paid_amount_fcfa bigint NOT NULL CHECK (paid_amount_fcfa >= 0),
  remaining_amount_fcfa bigint NOT NULL DEFAULT 0 CHECK (remaining_amount_fcfa >= 0),
  second_payment_due_date date,
  is_settled boolean NOT NULL DEFAULT true,
  billing_days integer NOT NULL CHECK (billing_days BETWEEN 1 AND 730),
  start_date date NOT NULL,
  renewal_date date NOT NULL,
  status public.subscription_status NOT NULL DEFAULT 'active',
  is_current boolean NOT NULL DEFAULT false,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX subscriptions_one_current_per_learner_idx
  ON public.subscriptions (learner_id)
  WHERE is_current;
CREATE INDEX subscriptions_learner_id_idx ON public.subscriptions (learner_id);
CREATE INDEX subscriptions_plan_id_idx ON public.subscriptions (plan_id);
CREATE INDEX subscriptions_start_date_idx ON public.subscriptions (start_date);
CREATE INDEX subscriptions_current_renewal_date_idx
  ON public.subscriptions (renewal_date)
  WHERE is_current;
CREATE INDEX subscriptions_unsettled_due_idx
  ON public.subscriptions (second_payment_due_date)
  WHERE NOT is_settled AND remaining_amount_fcfa > 0;

-- 7. Learner Audit Events
CREATE TABLE public.learner_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  learner_id uuid NOT NULL REFERENCES public.learners(id) ON DELETE CASCADE,
  type public.learner_event_type NOT NULL,
  from_value text,
  to_value text,
  actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name text NOT NULL DEFAULT 'Hannah Richter',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX learner_events_learner_id_idx ON public.learner_events (learner_id, created_at DESC);
CREATE INDEX learner_events_actor_id_idx ON public.learner_events (actor_id);

-- 8. Learners Overview View (security_invoker respects caller RLS)
CREATE OR REPLACE VIEW public.learners_overview
WITH (security_invoker = true)
AS
SELECT
  l.id,
  l.profile_id,
  l.full_name,
  l.email,
  l.company_name,
  l.country_code::text AS country_code,
  l.english_level,
  l.status,
  l.teacher_id,
  t.full_name AS teacher_name,
  p.id AS plan_id,
  p.slug AS plan_slug,
  p.name AS plan_name,
  s.renewal_date,
  (s.renewal_date - (now() AT TIME ZONE 'Europe/Paris')::date)::integer AS days_left,
  COALESCE(pending.remaining_amount_fcfa, 0)::bigint AS pending_completion_fcfa,
  pending.second_payment_due_date AS pending_completion_due_date,
  l.enrolled_at,
  l.notes,
  l.created_at,
  l.updated_at
FROM public.learners l
JOIN public.subscriptions s
  ON s.learner_id = l.id AND s.is_current = true
JOIN public.plans p
  ON p.id = s.plan_id
LEFT JOIN public.teachers t
  ON t.id = l.teacher_id
LEFT JOIN LATERAL (
  SELECT sub.remaining_amount_fcfa, sub.second_payment_due_date
  FROM public.subscriptions sub
  WHERE sub.learner_id = l.id
    AND sub.is_settled = false
    AND sub.remaining_amount_fcfa > 0
  ORDER BY sub.created_at DESC
  LIMIT 1
) pending ON true;
