-- Preview completed units with zero duration and valid production timestamps.
SELECT
  sn_id,
  req_id,
  unit_no,
  sn_produksi,
  start_prod_time,
  end_prod_time,
  total_paused_sec,
  prod_duration_min,
  GREATEST(
    1,
    ROUND(
      (EXTRACT(EPOCH FROM (end_prod_time - start_prod_time)) - COALESCE(total_paused_sec, 0)) / 60.0
    )::integer
  ) AS corrected_duration_min
FROM public.production_serial_number
WHERE COALESCE(prod_duration_min, 0) = 0
  AND start_prod_time IS NOT NULL
  AND end_prod_time IS NOT NULL
  AND end_prod_time > start_prod_time
  AND EXTRACT(EPOCH FROM (end_prod_time - start_prod_time)) - COALESCE(total_paused_sec, 0) > 0
ORDER BY req_id, unit_no;

-- Repair only rows whose stored duration is zero and whose net duration is positive.
WITH recalculated AS (
  SELECT
    sn_id,
    GREATEST(
      1,
      ROUND(
        (EXTRACT(EPOCH FROM (end_prod_time - start_prod_time)) - COALESCE(total_paused_sec, 0)) / 60.0
      )::integer
    ) AS corrected_duration_min
  FROM public.production_serial_number
  WHERE COALESCE(prod_duration_min, 0) = 0
    AND start_prod_time IS NOT NULL
    AND end_prod_time IS NOT NULL
    AND end_prod_time > start_prod_time
    AND EXTRACT(EPOCH FROM (end_prod_time - start_prod_time)) - COALESCE(total_paused_sec, 0) > 0
)
UPDATE public.production_serial_number AS sn
SET prod_duration_min = recalculated.corrected_duration_min,
    updated_date = now()
FROM recalculated
WHERE sn.sn_id = recalculated.sn_id
  AND COALESCE(sn.prod_duration_min, 0) = 0
RETURNING sn.sn_id, sn.req_id, sn.unit_no, sn.sn_produksi, sn.prod_duration_min;
