-- 068_thesis_review_notes.sql
-- Add structured Recommendations, Suggestions, and Side Notes columns to thesis_reviews.

BEGIN;

ALTER TABLE public.thesis_reviews
  ADD COLUMN IF NOT EXISTS recommendations TEXT,
  ADD COLUMN IF NOT EXISTS suggestions TEXT,
  ADD COLUMN IF NOT EXISTS side_notes TEXT;

COMMIT;
