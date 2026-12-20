-- Align the work-order PRP reference with the text key used by production_prp.
ALTER TABLE public.production_order
  ALTER COLUMN prp_id TYPE text
  USING prp_id::text;
