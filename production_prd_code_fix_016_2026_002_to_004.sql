BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.production_request
    WHERE req_id = 'PRD 016 2026/002'
      AND project_name = 'PRD 016 2026.004 (ADT)'
  ) THEN
    RAISE EXCEPTION 'Request PRD 016 2026/002 dengan project PRD 016 2026.004 (ADT) tidak ditemukan.';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.production_request WHERE req_id = 'PRD 016 2026/004'
  ) THEN
    RAISE EXCEPTION 'Kode PRD 016 2026/004 sudah digunakan.';
  END IF;
END $$;

CREATE TEMP TABLE prd_req_fk_snapshot ON COMMIT DROP AS
SELECT
  c.oid AS constraint_oid,
  child_ns.nspname AS child_schema,
  child_table.relname AS child_table,
  c.conname AS constraint_name,
  pg_get_constraintdef(c.oid, true) AS constraint_definition
FROM pg_constraint c
JOIN pg_class child_table ON child_table.oid = c.conrelid
JOIN pg_namespace child_ns ON child_ns.oid = child_table.relnamespace
WHERE c.contype = 'f'
  AND c.confrelid = 'public.production_request'::regclass;

DO $$
DECLARE fk record;
BEGIN
  FOR fk IN SELECT * FROM prd_req_fk_snapshot LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      fk.child_schema, fk.child_table, fk.constraint_name
    );
  END LOOP;
END $$;

UPDATE public.production_status SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_estimation SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_prp SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_material_request SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_service_request SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_serial_number SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_material SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_l1_return SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_order SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_finish_good SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_fir SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_checklist_log SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_unit_setting SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.qc_requests SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';
UPDATE public.production_request SET req_id = 'PRD 016 2026/004' WHERE req_id = 'PRD 016 2026/002';

DO $$
DECLARE fk record;
BEGIN
  FOR fk IN SELECT * FROM prd_req_fk_snapshot LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I %s',
      fk.child_schema, fk.child_table, fk.constraint_name, fk.constraint_definition
    );
  END LOOP;
END $$;

COMMIT;
