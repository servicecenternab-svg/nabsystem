ALTER TABLE public.production_estimation
  ADD COLUMN IF NOT EXISTS work_schedule jsonb,
  ADD COLUMN IF NOT EXISTS estimated_finish_date date;

NOTIFY pgrst, 'reload schema';
