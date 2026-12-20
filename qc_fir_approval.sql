ALTER TABLE public.production_fir
  ADD COLUMN IF NOT EXISTS stage_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS approval_status text NOT NULL DEFAULT 'NOT_SUBMITTED',
  ADD COLUMN IF NOT EXISTS pjt_approved_by text,
  ADD COLUMN IF NOT EXISTS pjt_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS pjt_signature text,
  ADD COLUMN IF NOT EXISTS production_approved_by text,
  ADD COLUMN IF NOT EXISTS production_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS production_signature text,
  ADD COLUMN IF NOT EXISTS production_synced_at timestamptz;

CREATE TABLE IF NOT EXISTS public.qc_fir_workflow (
  fir_id uuid PRIMARY KEY REFERENCES public.production_fir(fir_id) ON DELETE CASCADE,
  stage_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  approval_status text NOT NULL DEFAULT 'NOT_SUBMITTED',
  pjt_approved_by text,
  pjt_approved_at timestamptz,
  pjt_signature text,
  production_approved_by text,
  production_approved_at timestamptz,
  production_signature text,
  production_synced_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.qc_fir_workflow ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.sync_qc_fir_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.qc_fir_workflow (
    fir_id, stage_data, approval_status,
    pjt_approved_by, pjt_approved_at, pjt_signature,
    production_approved_by, production_approved_at, production_signature,
    production_synced_at, updated_at
  ) VALUES (
    NEW.fir_id, NEW.stage_data, NEW.approval_status,
    NEW.pjt_approved_by, NEW.pjt_approved_at, NEW.pjt_signature,
    NEW.production_approved_by, NEW.production_approved_at, NEW.production_signature,
    NEW.production_synced_at, COALESCE(NEW.updated_at, now())
  )
  ON CONFLICT (fir_id) DO UPDATE SET
    stage_data = EXCLUDED.stage_data,
    approval_status = EXCLUDED.approval_status,
    pjt_approved_by = EXCLUDED.pjt_approved_by,
    pjt_approved_at = EXCLUDED.pjt_approved_at,
    pjt_signature = EXCLUDED.pjt_signature,
    production_approved_by = EXCLUDED.production_approved_by,
    production_approved_at = EXCLUDED.production_approved_at,
    production_signature = EXCLUDED.production_signature,
    production_synced_at = EXCLUDED.production_synced_at,
    updated_at = EXCLUDED.updated_at;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS qc_fir_workflow_sync ON public.production_fir;
CREATE TRIGGER qc_fir_workflow_sync
AFTER INSERT OR UPDATE OF
  stage_data, approval_status,
  pjt_approved_by, pjt_approved_at, pjt_signature,
  production_approved_by, production_approved_at, production_signature,
  production_synced_at
ON public.production_fir
FOR EACH ROW
EXECUTE FUNCTION public.sync_qc_fir_workflow();

UPDATE public.production_fir
SET approval_status = 'PENDING_PJT'
WHERE status = 'SUBMITTED'
  AND approval_status = 'NOT_SUBMITTED';

INSERT INTO public.qc_fir_workflow (
  fir_id, stage_data, approval_status,
  pjt_approved_by, pjt_approved_at, pjt_signature,
  production_approved_by, production_approved_at, production_signature,
  production_synced_at, updated_at
)
SELECT
  fir_id, stage_data, approval_status,
  pjt_approved_by, pjt_approved_at, pjt_signature,
  production_approved_by, production_approved_at, production_signature,
  production_synced_at, COALESCE(updated_at, now())
FROM public.production_fir
ON CONFLICT (fir_id) DO UPDATE SET
  stage_data = EXCLUDED.stage_data,
  approval_status = EXCLUDED.approval_status,
  pjt_approved_by = EXCLUDED.pjt_approved_by,
  pjt_approved_at = EXCLUDED.pjt_approved_at,
  pjt_signature = EXCLUDED.pjt_signature,
  production_approved_by = EXCLUDED.production_approved_by,
  production_approved_at = EXCLUDED.production_approved_at,
  production_signature = EXCLUDED.production_signature,
  production_synced_at = EXCLUDED.production_synced_at,
  updated_at = EXCLUDED.updated_at;

CREATE INDEX IF NOT EXISTS idx_production_fir_approval_queue
  ON public.production_fir (approval_status, submitted_at)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_qc_fir_workflow_status
  ON public.qc_fir_workflow (approval_status, updated_at);

NOTIFY pgrst, 'reload schema';
