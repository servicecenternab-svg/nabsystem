BEGIN;

ALTER TABLE public.master_item
  ADD COLUMN IF NOT EXISTS model text;

WITH unique_product_models AS (
  SELECT
    lower(btrim(product_name)) AS product_key,
    min(btrim(model)) AS model
  FROM public.master_product
  WHERE nullif(btrim(product_name), '') IS NOT NULL
    AND nullif(btrim(model), '') IS NOT NULL
  GROUP BY lower(btrim(product_name))
  HAVING count(DISTINCT lower(btrim(model))) = 1
)
UPDATE public.master_item AS item
SET model = matched.model
FROM unique_product_models AS matched
WHERE lower(btrim(item.product_name)) = matched.product_key
  AND nullif(btrim(item.model), '') IS NULL;

WITH bom_item_models AS (
  SELECT parent_item_code AS item_code, product_name, model
  FROM public.master_bom
  WHERE nullif(btrim(parent_item_code), '') IS NOT NULL
    AND nullif(btrim(product_name), '') IS NOT NULL
    AND nullif(btrim(model), '') IS NOT NULL

  UNION ALL

  SELECT detail.component_item_code AS item_code, bom.product_name, bom.model
  FROM public.master_bom_detail AS detail
  JOIN public.master_bom AS bom ON bom.bom_id = detail.bom_id
  WHERE nullif(btrim(detail.component_item_code), '') IS NOT NULL
    AND nullif(btrim(bom.product_name), '') IS NOT NULL
    AND nullif(btrim(bom.model), '') IS NOT NULL
),
unique_bom_item_models AS (
  SELECT
    upper(btrim(item_code)) AS item_code_key,
    lower(btrim(product_name)) AS product_key,
    min(btrim(model)) AS model
  FROM bom_item_models
  GROUP BY upper(btrim(item_code)), lower(btrim(product_name))
  HAVING count(DISTINCT lower(btrim(model))) = 1
)
UPDATE public.master_item AS item
SET model = matched.model
FROM unique_bom_item_models AS matched
WHERE upper(btrim(item.item_code)) = matched.item_code_key
  AND lower(btrim(item.product_name)) = matched.product_key
  AND nullif(btrim(item.model), '') IS NULL;

COMMIT;
