BEGIN;

CREATE TEMP TABLE prd_code_map ON COMMIT DROP AS
WITH existing_codes AS (
  SELECT
    substring(req_id FROM '^PRD ([0-9]{3}) ') AS product_id,
    substring(req_id FROM '^PRD [0-9]{3} ([0-9]{4})/')::integer AS production_year,
    substring(req_id FROM '/([0-9]{3})$')::integer AS sequence_no
  FROM public.production_request
  WHERE req_id ~ '^PRD [0-9]{3} [0-9]{4}/[0-9]{3}$'
),
max_existing AS (
  SELECT product_id AS existing_product_id,
         production_year AS existing_production_year,
         max(sequence_no) AS max_sequence
  FROM existing_codes
  GROUP BY product_id, production_year
),
old_requests AS (
  SELECT
    pr.req_id AS old_req_id,
    mp.product_id,
    extract(year FROM pr.created_date)::integer AS production_year,
    row_number() OVER (
      PARTITION BY mp.product_id, extract(year FROM pr.created_date)
      ORDER BY pr.created_date, pr.req_id
    ) AS request_sequence
  FROM public.production_request pr
  JOIN public.master_product mp
    ON lower(trim(mp.product_name)) = lower(trim(pr.product_name))
   AND lower(trim(coalesce(mp.model, ''))) = lower(trim(coalesce(pr.model, '')))
  WHERE pr.req_id NOT LIKE 'PRD %'
)
SELECT
  old_requests.old_req_id,
  'PRD ' || lpad(old_requests.product_id, 3, '0') || ' '
    || old_requests.production_year || '/'
    || lpad((coalesce(max_existing.max_sequence, 0) + old_requests.request_sequence)::text, 3, '0') AS new_req_id
FROM old_requests
LEFT JOIN max_existing
  ON max_existing.existing_product_id = old_requests.product_id
 AND max_existing.existing_production_year = old_requests.production_year;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.production_request pr
    LEFT JOIN public.master_product mp
      ON lower(trim(mp.product_name)) = lower(trim(pr.product_name))
     AND lower(trim(coalesce(mp.model, ''))) = lower(trim(coalesce(pr.model, '')))
    WHERE pr.req_id NOT LIKE 'PRD %'
      AND mp.product_id IS NULL
  ) THEN
    RAISE EXCEPTION 'Tidak semua request lama memiliki pasangan product_id/model di master_product.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM prd_code_map map
    JOIN public.production_request pr ON pr.req_id = map.new_req_id
  ) THEN
    RAISE EXCEPTION 'Kode PRD baru bertabrakan dengan req_id yang sudah ada.';
  END IF;
END $$;

CREATE TEMP TABLE prd_fk_snapshot ON COMMIT DROP AS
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
  FOR fk IN SELECT * FROM prd_fk_snapshot LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I DROP CONSTRAINT %I',
      fk.child_schema, fk.child_table, fk.constraint_name
    );
  END LOOP;
END $$;

UPDATE public.production_status target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_estimation target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_prp target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_material_request target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_service_request target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_serial_number target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_material target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_l1_return target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_order target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_finish_good target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_fir target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_checklist_log target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_unit_setting target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.qc_requests target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

UPDATE public.production_request target
SET req_id = map.new_req_id
FROM prd_code_map map
WHERE target.req_id = map.old_req_id;

DO $$
DECLARE fk record;
BEGIN
  FOR fk IN SELECT * FROM prd_fk_snapshot LOOP
    EXECUTE format(
      'ALTER TABLE %I.%I ADD CONSTRAINT %I %s',
      fk.child_schema, fk.child_table, fk.constraint_name, fk.constraint_definition
    );
  END LOOP;
END $$;

COMMIT;
