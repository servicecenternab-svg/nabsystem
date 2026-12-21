CREATE TABLE IF NOT EXISTS public.production_unit_setting (
  setting_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  req_id text NOT NULL,
  sn_id text NOT NULL UNIQUE,
  sn_produksi text NOT NULL,
  performed_by text NOT NULL,
  software_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  parameter_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  factory_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  factory_qc_checked_by text,
  factory_qc_checked_at timestamptz,
  s12_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  s12_qc_checked_by text,
  s12_qc_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS factory_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS factory_qc_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS factory_qc_checked_at timestamptz;

ALTER TABLE public.production_unit_setting
  DROP COLUMN IF EXISTS patient_monitor_qc_checks;

ALTER TABLE public.production_unit_setting
  DROP COLUMN IF EXISTS patient_monitor_qc_checked_by;

ALTER TABLE public.production_unit_setting
  DROP COLUMN IF EXISTS patient_monitor_qc_checked_at;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS s12_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS s12_qc_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS s12_qc_checked_at timestamptz;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_checked_at timestamptz;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_postproduction_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_postproduction_qc_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS infusion_pump_postproduction_qc_checked_at timestamptz;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_postproduction_qc_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_postproduction_qc_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_postproduction_qc_checked_at timestamptz;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_setting_checks jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_setting_checked_by text;

ALTER TABLE public.production_unit_setting
  ADD COLUMN IF NOT EXISTS sp_s300_setting_checked_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_production_unit_setting_req_id
  ON public.production_unit_setting (req_id);

GRANT SELECT, INSERT, UPDATE
  ON TABLE public.production_unit_setting
  TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
