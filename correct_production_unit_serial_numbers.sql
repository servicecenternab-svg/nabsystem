CREATE OR REPLACE FUNCTION public.correct_production_unit_serial_numbers(
  p_req_id text,
  p_corrections jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  correction jsonb;
  unit_row public.production_serial_number%ROWTYPE;
  target_sn_id text;
  target_unit_no integer;
  target_original_unit_no integer;
  new_sn_pabrikan text;
  new_sn_produksi text;
  new_sn_customer text;
  new_service_serial text;
  old_serials text[];
  linked_request_ids text[];
  expected_rows bigint;
  updated_rows bigint;
  corrected_count integer := 0;
  correction_index integer := 0;
  next_temp_unit_no integer;
BEGIN
  IF p_req_id IS NULL OR btrim(p_req_id) = '' THEN
    RAISE EXCEPTION 'Request ID wajib diisi.';
  END IF;
  IF jsonb_typeof(p_corrections) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Daftar koreksi SN kosong atau formatnya tidak valid.';
  END IF;
  IF jsonb_array_length(p_corrections) = 0 THEN
    RAISE EXCEPTION 'Daftar koreksi SN kosong atau formatnya tidak valid.';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(p_corrections) AS item(value)
     GROUP BY upper(btrim(item.value->>'sn_produksi'))
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'SN Produksi yang sama muncul lebih dari sekali dalam batch koreksi.';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(p_corrections) AS item(value)
     GROUP BY item.value->>'sn_id'
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Unit yang sama muncul lebih dari sekali dalam batch koreksi.';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(p_corrections) AS item(value)
     WHERE (item.value->>'unit_no')::integer < 1
  ) THEN
    RAISE EXCEPTION 'UNIT NO harus berupa bilangan bulat lebih besar dari 0.';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(p_corrections) AS item(value)
     GROUP BY (item.value->>'unit_no')::integer
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'UNIT NO tidak boleh duplikat dalam satu request.';
  END IF;

  IF EXISTS (
    SELECT 1
      FROM jsonb_array_elements(p_corrections) AS item(value)
      JOIN public.production_serial_number other_unit
        ON other_unit.req_id = p_req_id
       AND other_unit.unit_no = (item.value->>'unit_no')::integer
       AND other_unit.sn_id <> item.value->>'sn_id'
     WHERE NOT EXISTS (
       SELECT 1
         FROM jsonb_array_elements(p_corrections) AS batch_item(value)
        WHERE batch_item.value->>'sn_id' = other_unit.sn_id
     )
  ) THEN
    RAISE EXCEPTION 'UNIT NO yang dipilih sudah digunakan oleh unit lain dalam request ini.';
  END IF;

  SELECT coalesce(max(unit_no), 0) + jsonb_array_length(p_corrections) + 1
    INTO next_temp_unit_no
    FROM public.production_serial_number
   WHERE req_id = p_req_id;

  FOR correction IN SELECT value FROM jsonb_array_elements(p_corrections)
  LOOP
    target_sn_id := correction->>'sn_id';
    target_original_unit_no := coalesce(
      nullif(correction->>'original_unit_no', '')::integer,
      (correction->>'unit_no')::integer
    );

    UPDATE public.production_serial_number
       SET unit_no = next_temp_unit_no + correction_index
     WHERE sn_id = target_sn_id
       AND req_id = p_req_id
       AND unit_no = target_original_unit_no;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> 1 THEN
      RAISE EXCEPTION 'Unit No % tidak ditemukan pada request %.', target_original_unit_no, p_req_id;
    END IF;
    correction_index := correction_index + 1;
  END LOOP;

  FOR correction IN SELECT value FROM jsonb_array_elements(p_corrections)
  LOOP
    target_sn_id := correction->>'sn_id';
    target_unit_no := (correction->>'unit_no')::integer;
    target_original_unit_no := coalesce(
      nullif(correction->>'original_unit_no', '')::integer,
      target_unit_no
    );
    new_sn_pabrikan := coalesce(nullif(btrim(correction->>'sn_pabrikan'), ''), '-');
    new_sn_produksi := upper(btrim(coalesce(correction->>'sn_produksi', '')));
    new_sn_customer := coalesce(nullif(btrim(correction->>'sn_customer'), ''), '-');

    IF target_sn_id IS NULL OR target_sn_id = '' OR new_sn_produksi = '' OR new_sn_produksi = '-' THEN
      RAISE EXCEPTION 'SN Produksi dan SN unit wajib diisi.';
    END IF;

    SELECT *
      INTO unit_row
      FROM public.production_serial_number
     WHERE sn_id = target_sn_id
       AND req_id = p_req_id
     FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unit No % tidak ditemukan pada request %.', target_original_unit_no, p_req_id;
    END IF;

    IF EXISTS (
      SELECT 1
        FROM public.production_serial_number other_unit
       WHERE upper(btrim(other_unit.sn_produksi)) = new_sn_produksi
         AND other_unit.sn_id <> target_sn_id
         AND NOT EXISTS (
           SELECT 1
             FROM jsonb_array_elements(p_corrections) AS batch_item(value)
            WHERE batch_item.value->>'sn_id' = other_unit.sn_id
         )
    ) OR EXISTS (
      SELECT 1
        FROM public.production_finish_good fg
       WHERE upper(btrim(fg.sn_produksi)) = new_sn_produksi
         AND fg.sn_id <> target_sn_id
         AND NOT EXISTS (
           SELECT 1
             FROM jsonb_array_elements(p_corrections) AS batch_item(value)
            WHERE batch_item.value->>'sn_id' = fg.sn_id
         )
    ) THEN
      RAISE EXCEPTION 'SN Produksi % sudah digunakan oleh unit lain.', new_sn_produksi;
    END IF;

    old_serials := ARRAY[]::text[];
    IF nullif(btrim(unit_row.sn_produksi), '') IS NOT NULL AND unit_row.sn_produksi <> '-' THEN
      old_serials := array_append(old_serials, unit_row.sn_produksi);
    END IF;
    IF nullif(btrim(unit_row.sn_pabrikan), '') IS NOT NULL
       AND unit_row.sn_pabrikan <> '-'
       AND NOT (unit_row.sn_pabrikan = ANY(old_serials)) THEN
      old_serials := array_append(old_serials, unit_row.sn_pabrikan);
    END IF;
    new_service_serial := CASE
      WHEN new_sn_produksi <> '-' THEN new_sn_produksi
      ELSE new_sn_pabrikan
    END;

    IF EXISTS (
      SELECT 1
        FROM unnest(old_serials) AS old_serial(value)
       WHERE (
         SELECT count(*)
           FROM public.production_serial_number other_unit
          WHERE other_unit.req_id = p_req_id
            AND (other_unit.sn_produksi = old_serial.value OR other_unit.sn_pabrikan = old_serial.value)
       ) > 1
    ) THEN
      RAISE EXCEPTION 'SN lama Unit No % juga tercatat pada unit lain; request/service terkait tidak dapat dipetakan dengan aman.', target_unit_no;
    END IF;

    SELECT coalesce(array_agg(request_id::text), ARRAY[]::text[])
      INTO linked_request_ids
      FROM public.request
     WHERE instansi = 'Request Production: ' || p_req_id
       AND divisi LIKE 'Produksi - %'
       AND serial_number = ANY(old_serials);

    IF cardinality(linked_request_ids) > 0 THEN
      SELECT count(*)
        INTO expected_rows
        FROM public.service
       WHERE request_id::text = ANY(linked_request_ids);

      UPDATE public.service
         SET sn = new_service_serial
       WHERE request_id::text = ANY(linked_request_ids);
      GET DIAGNOSTICS updated_rows = ROW_COUNT;
      IF updated_rows <> expected_rows THEN
        RAISE EXCEPTION 'Tidak semua data service untuk Unit No % berhasil diselaraskan.', target_unit_no;
      END IF;

      SELECT count(*)
        INTO expected_rows
        FROM public.request
       WHERE request_id::text = ANY(linked_request_ids);

      UPDATE public.request
         SET serial_number = new_service_serial
       WHERE request_id::text = ANY(linked_request_ids);
      GET DIAGNOSTICS updated_rows = ROW_COUNT;
      IF updated_rows <> expected_rows THEN
        RAISE EXCEPTION 'Tidak semua request service untuk Unit No % berhasil diselaraskan.', target_unit_no;
      END IF;
    END IF;

    SELECT count(*) INTO expected_rows FROM public.production_checklist_log WHERE sn_id = target_sn_id;
    UPDATE public.production_checklist_log
       SET unit_no = target_unit_no,
           sn_pabrikan = new_sn_pabrikan,
           sn_produksi = new_sn_produksi,
           sn_customer = new_sn_customer
     WHERE sn_id = target_sn_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> expected_rows THEN
      RAISE EXCEPTION 'Gagal menyelaraskan checklist untuk Unit No %.', target_unit_no;
    END IF;

    SELECT count(*) INTO expected_rows FROM public.production_unit_setting WHERE sn_id = target_sn_id;
    UPDATE public.production_unit_setting
       SET sn_produksi = new_sn_produksi
     WHERE sn_id = target_sn_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> expected_rows THEN
      RAISE EXCEPTION 'Gagal menyelaraskan data Setting untuk Unit No %.', target_unit_no;
    END IF;

    SELECT count(*) INTO expected_rows FROM public.production_fir WHERE sn_id = target_sn_id;
    UPDATE public.production_fir
       SET sn_produksi = new_sn_produksi,
           sn_customer = new_sn_customer
     WHERE sn_id = target_sn_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> expected_rows THEN
      RAISE EXCEPTION 'Gagal menyelaraskan FIR untuk Unit No %.', target_unit_no;
    END IF;

    SELECT count(*) INTO expected_rows FROM public.qc_requests WHERE sn_id = target_sn_id;
    UPDATE public.qc_requests
       SET sn_produksi = new_sn_produksi,
           sn_customer = new_sn_customer
     WHERE sn_id = target_sn_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> expected_rows THEN
      RAISE EXCEPTION 'Gagal menyelaraskan request QC untuk Unit No %.', target_unit_no;
    END IF;

    SELECT count(*) INTO expected_rows FROM public.production_finish_good WHERE sn_id = target_sn_id;
    UPDATE public.production_finish_good
       SET sn_produksi = new_sn_produksi,
           sn_customer = new_sn_customer
     WHERE sn_id = target_sn_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> expected_rows THEN
      RAISE EXCEPTION 'Gagal menyelaraskan Finish Good untuk Unit No %.', target_unit_no;
    END IF;

    UPDATE public.production_serial_number
       SET sn_pabrikan = new_sn_pabrikan,
           sn_produksi = new_sn_produksi,
           sn_customer = new_sn_customer,
           unit_no = target_unit_no,
           updated_date = now()
     WHERE sn_id = target_sn_id
       AND req_id = p_req_id;
    GET DIAGNOSTICS updated_rows = ROW_COUNT;
    IF updated_rows <> 1 THEN
      RAISE EXCEPTION 'Gagal memperbarui SN utama Unit No %.', target_unit_no;
    END IF;

    corrected_count := corrected_count + 1;
  END LOOP;

  RETURN corrected_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.correct_production_unit_serial_numbers(text, jsonb)
  TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
