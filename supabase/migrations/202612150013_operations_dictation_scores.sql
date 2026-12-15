-- Migration 013: Dedicated Dictation call criteria (Dictation & Reading & Pronunciation)
-- Allows teachers to enter flexible numeric scores (e.g. 8 in Dictation + 2 in Reading & Pronunciation on /10, or up to /20 for B1-C1).

ALTER TABLE public.action_reports
  ADD COLUMN IF NOT EXISTS dictation_score numeric(4,2)
    CHECK (dictation_score IS NULL OR (dictation_score >= 0 AND dictation_score <= 20)),
  ADD COLUMN IF NOT EXISTS reading_pronunciation_score numeric(4,2)
    CHECK (reading_pronunciation_score IS NULL OR (reading_pronunciation_score >= 0 AND reading_pronunciation_score <= 20));
