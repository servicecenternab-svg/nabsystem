DO $$
DECLARE
  constraint_definition text;
  constraint_expression text;
BEGIN
  SELECT pg_get_constraintdef(oid)
    INTO constraint_definition
    FROM pg_constraint
   WHERE conrelid = 'public.production_finish_good'::regclass
     AND conname = 'production_finish_good_status_check'
     AND contype = 'c';

  IF constraint_definition IS NULL THEN
    RAISE EXCEPTION 'Constraint production_finish_good_status_check was not found';
  END IF;

  IF position(quote_literal('READY') IN constraint_definition) > 0 THEN
    RETURN;
  END IF;

  constraint_expression := substring(constraint_definition FROM '^CHECK \((.*)\)$');
  IF constraint_expression IS NULL THEN
    RAISE EXCEPTION 'Could not parse production_finish_good_status_check: %', constraint_definition;
  END IF;

  ALTER TABLE public.production_finish_good
    DROP CONSTRAINT production_finish_good_status_check;

  EXECUTE format(
    'ALTER TABLE public.production_finish_good ADD CONSTRAINT production_finish_good_status_check CHECK ((%s) OR status = %L)',
    constraint_expression,
    'READY'
  );
END
$$;
