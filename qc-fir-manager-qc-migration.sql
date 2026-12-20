ALTER TABLE public.production_fir
  ADD COLUMN IF NOT EXISTS manager_qc_approved_by text,
  ADD COLUMN IF NOT EXISTS manager_qc_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS manager_qc_signature text;

ALTER TABLE public.qc_fir_workflow
  ADD COLUMN IF NOT EXISTS manager_qc_approved_by text,
  ADD COLUMN IF NOT EXISTS manager_qc_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS manager_qc_signature text;

CREATE OR REPLACE FUNCTION public.sync_qc_fir_workflow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.qc_fir_workflow (
    fir_id, stage_data, approval_status,
    manager_qc_approved_by, manager_qc_approved_at, manager_qc_signature,
    pjt_approved_by, pjt_approved_at, pjt_signature,
    production_approved_by, production_approved_at, production_signature,
    production_synced_at, updated_at
  ) VALUES (
    NEW.fir_id, NEW.stage_data, NEW.approval_status,
    NEW.manager_qc_approved_by, NEW.manager_qc_approved_at, NEW.manager_qc_signature,
    NEW.pjt_approved_by, NEW.pjt_approved_at, NEW.pjt_signature,
    NEW.production_approved_by, NEW.production_approved_at, NEW.production_signature,
    NEW.production_synced_at, COALESCE(NEW.updated_at, now())
  )
  ON CONFLICT (fir_id) DO UPDATE SET
    stage_data = EXCLUDED.stage_data,
    approval_status = EXCLUDED.approval_status,
    manager_qc_approved_by = EXCLUDED.manager_qc_approved_by,
    manager_qc_approved_at = EXCLUDED.manager_qc_approved_at,
    manager_qc_signature = EXCLUDED.manager_qc_signature,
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
  manager_qc_approved_by, manager_qc_approved_at, manager_qc_signature,
  pjt_approved_by, pjt_approved_at, pjt_signature,
  production_approved_by, production_approved_at, production_signature,
  production_synced_at
ON public.production_fir
FOR EACH ROW
EXECUTE FUNCTION public.sync_qc_fir_workflow();

UPDATE public.production_fir
SET approval_status = 'APPROVED'
WHERE approval_status = 'PENDING_PRODUCTION'
  AND pjt_approved_at IS NOT NULL;

UPDATE public.production_fir
SET approval_status = 'PENDING_PJT'
WHERE approval_status = 'PENDING_PRODUCTION';

UPDATE public.production_fir
SET approval_status = 'PENDING_MANAGER_QC'
WHERE status = 'SUBMITTED'
  AND approval_status = 'PENDING_PJT'
  AND manager_qc_approved_at IS NULL;

NOTIFY pgrst, 'reload schema';
