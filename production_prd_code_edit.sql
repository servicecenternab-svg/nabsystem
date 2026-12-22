BEGIN;

DO $$
DECLARE
  fk record;
  definition text;
BEGIN
  FOR fk IN
    SELECT
      child_ns.nspname AS child_schema,
      child_table.relname AS child_table,
      c.conname AS constraint_name,
      c.oid AS constraint_oid
    FROM pg_constraint c
    JOIN pg_class child_table ON child_table.oid = c.conrelid
    JOIN pg_namespace child_ns ON child_ns.oid = child_table.relnamespace
    WHERE c.contype = 'f'
      AND c.confrelid = 'public.production_request'::regclass
      AND c.confupdtype <> 'c'
  LOOP
    definition := pg_get_constraintdef(fk.constraint_oid, true);
    IF definition ILIKE '%ON UPDATE %' THEN
      definition := regexp_replace(
        definition,
        'ON UPDATE (NO ACTION|RESTRICT|SET NULL([[:space:]]*\([^)]*\))?|SET DEFAULT|CASCADE)',
        'ON UPDATE CASCADE',
        'i'
      );
    ELSE
      definition := regexp_replace(
        definition,
        '(REFERENCES [^()]+\([^()]*\))',
        E'\\1 ON UPDATE CASCADE',
        'i'
      );
    END IF;
    IF definition NOT ILIKE '%ON UPDATE CASCADE%' THEN
      RAISE EXCEPTION 'Tidak dapat menyiapkan ON UPDATE CASCADE untuk constraint %.', fk.constraint_name;
    END IF;

    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      fk.child_schema, fk.child_table, fk.constraint_name
    );
    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I %s',
      fk.child_schema, fk.child_table, fk.constraint_name, definition
    );
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.sync_production_request_code_references()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF NEW.req_id IS DISTINCT FROM OLD.req_id THEN
    UPDATE public.production_status SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_estimation SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_prp SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_material_request SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_service_request SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_serial_number SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_material SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_l1_return SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_order SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_finish_good SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_fir SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_checklist_log SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.production_unit_setting SET req_id = NEW.req_id WHERE req_id = OLD.req_id;
    UPDATE public.qc_requests SET req_id = NEW.req_id WHERE req_id = OLD.req_id;

    UPDATE public.production_serial_number
    SET wo_id = 'WO-' || NEW.req_id
    WHERE req_id = NEW.req_id AND wo_id = 'WO-' || OLD.req_id;
    UPDATE public.production_material
    SET wo_id = 'WO-' || NEW.req_id
    WHERE req_id = NEW.req_id AND wo_id = 'WO-' || OLD.req_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.sync_production_request_code_references() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sync_production_request_code_references() TO anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_sync_production_request_code_references ON public.production_request;
CREATE TRIGGER trg_sync_production_request_code_references
AFTER UPDATE OF req_id ON public.production_request
FOR EACH ROW
WHEN (OLD.req_id IS DISTINCT FROM NEW.req_id)
EXECUTE FUNCTION public.sync_production_request_code_references();

DO $$
DECLARE
  updated_count integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM public.production_request
    WHERE req_id = 'PRD 019 2026/001'
      AND upper(trim(project_name)) = 'PRD 019 2026/002'
      AND upper(trim(product_name)) = 'IP SP DOCKING STATION'
  ) THEN
    RAISE EXCEPTION 'Request PRD 019 2026/001 untuk project PRD 019 2026/002 dan IP SP DOCKING STATION tidak ditemukan.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.production_request
    WHERE req_id = 'PRD 019 2026/002'
  ) THEN
    RAISE EXCEPTION 'PRD CODE PRD 019 2026/002 sudah digunakan.';
  END IF;

  UPDATE public.production_request
  SET req_id = 'PRD 019 2026/002'
  WHERE req_id = 'PRD 019 2026/001'
    AND upper(trim(project_name)) = 'PRD 019 2026/002'
    AND upper(trim(product_name)) = 'IP SP DOCKING STATION';
  GET DIAGNOSTICS updated_count = ROW_COUNT;
  IF updated_count <> 1 THEN
    RAISE EXCEPTION 'Tidak tepat satu Request Production yang diperbarui.';
  END IF;
END $$;

COMMIT;
