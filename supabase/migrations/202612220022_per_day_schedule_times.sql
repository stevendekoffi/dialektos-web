-- Migration 022: Store time_period and session_time per scheduled day in class_schedules
-- so a class can meet at different times on different days of the week.

ALTER TABLE public.class_schedules
  ADD COLUMN IF NOT EXISTS time_period text NULL CHECK (
    time_period IS NULL OR time_period IN ('daytime', 'afternoon', 'early_evening', 'late_evening')
  ),
  ADD COLUMN IF NOT EXISTS session_time text NOT NULL DEFAULT '';

-- Backfill existing schedule rows from their parent class time slot
UPDATE public.class_schedules cs
SET
  time_period = COALESCE(cs.time_period, c.time_period),
  session_time = CASE
    WHEN cs.session_time = '' THEN COALESCE(c.session_time, '')
    ELSE cs.session_time
  END
FROM public.classes c
WHERE c.id = cs.class_id;

CREATE INDEX IF NOT EXISTS class_schedules_day_time_idx
  ON public.class_schedules (day_of_week, session_time);
