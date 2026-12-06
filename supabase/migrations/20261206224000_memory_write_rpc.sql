-- Atomic memory writes for the service-side extractor.
-- Apply only after 20261206223000_memory_foundation.sql.

CREATE OR REPLACE FUNCTION public.apply_farmer_memory(
  p_farmer_id UUID,
  p_category TEXT,
  p_content TEXT,
  p_source_type TEXT,
  p_source_ref TEXT,
  p_metadata JSONB,
  p_existing_memory_id UUID DEFAULT NULL
)
RETURNS TABLE (operation_result TEXT, memory_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  inserted_memory_id UUID;
  matching_memory_id UUID;
  existing_category TEXT;
  existing_content TEXT;
BEGIN
  IF p_metadata IS NULL OR jsonb_typeof(p_metadata) <> 'object' THEN
    RAISE EXCEPTION 'metadata must be a JSON object';
  END IF;

  IF p_existing_memory_id IS NULL THEN
    INSERT INTO public.farmer_memories (
      farmer_id,
      category,
      content,
      source_type,
      source_ref,
      metadata
    )
    VALUES (
      p_farmer_id,
      p_category,
      p_content,
      p_source_type,
      p_source_ref,
      p_metadata
    )
    ON CONFLICT DO NOTHING
    RETURNING id INTO inserted_memory_id;

    IF inserted_memory_id IS NOT NULL THEN
      RETURN QUERY SELECT 'added'::TEXT, inserted_memory_id;
      RETURN;
    END IF;

    SELECT memory.id
      INTO matching_memory_id
      FROM public.farmer_memories AS memory
     WHERE memory.farmer_id = p_farmer_id
       AND memory.category = p_category
       AND memory.status = 'active'
       AND lower(regexp_replace(btrim(memory.content), '[[:space:]]+', ' ', 'g'))
           = lower(regexp_replace(btrim(p_content), '[[:space:]]+', ' ', 'g'))
     LIMIT 1;

    IF matching_memory_id IS NOT NULL THEN
      RETURN QUERY SELECT 'duplicate'::TEXT, matching_memory_id;
    ELSE
      RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID;
    END IF;
    RETURN;
  END IF;

  SELECT memory.category, memory.content
    INTO existing_category, existing_content
    FROM public.farmer_memories AS memory
   WHERE memory.id = p_existing_memory_id
     AND memory.farmer_id = p_farmer_id
     AND memory.status = 'active'
   FOR UPDATE;

  IF NOT FOUND OR existing_category <> p_category THEN
    RETURN QUERY SELECT 'stale'::TEXT, NULL::UUID;
    RETURN;
  END IF;

  IF lower(regexp_replace(btrim(existing_content), '[[:space:]]+', ' ', 'g'))
     = lower(regexp_replace(btrim(p_content), '[[:space:]]+', ' ', 'g')) THEN
    RETURN QUERY SELECT 'unchanged'::TEXT, p_existing_memory_id;
    RETURN;
  END IF;

  INSERT INTO public.farmer_memories (
    farmer_id,
    category,
    content,
    source_type,
    source_ref,
    metadata
  )
  VALUES (
    p_farmer_id,
    p_category,
    p_content,
    p_source_type,
    p_source_ref,
    p_metadata
  )
  ON CONFLICT DO NOTHING
  RETURNING id INTO inserted_memory_id;

  IF inserted_memory_id IS NULL THEN
    SELECT memory.id
      INTO matching_memory_id
      FROM public.farmer_memories AS memory
     WHERE memory.farmer_id = p_farmer_id
       AND memory.category = p_category
       AND memory.status = 'active'
       AND lower(regexp_replace(btrim(memory.content), '[[:space:]]+', ' ', 'g'))
           = lower(regexp_replace(btrim(p_content), '[[:space:]]+', ' ', 'g'))
     LIMIT 1;

    IF matching_memory_id IS NOT NULL THEN
      RETURN QUERY SELECT 'duplicate'::TEXT, matching_memory_id;
    ELSE
      RETURN QUERY SELECT 'conflict'::TEXT, NULL::UUID;
    END IF;
    RETURN;
  END IF;

  UPDATE public.farmer_memories
     SET status = 'superseded',
         superseded_by = inserted_memory_id,
         superseded_at = now()
   WHERE id = p_existing_memory_id
     AND farmer_id = p_farmer_id
     AND status = 'active';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'memory changed while applying update';
  END IF;

  RETURN QUERY SELECT 'updated'::TEXT, inserted_memory_id;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_farmer_memory(
  UUID, TEXT, TEXT, TEXT, TEXT, JSONB, UUID
) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.apply_farmer_memory(
  UUID, TEXT, TEXT, TEXT, TEXT, JSONB, UUID
) TO service_role;

COMMENT ON FUNCTION public.apply_farmer_memory(
  UUID, TEXT, TEXT, TEXT, TEXT, JSONB, UUID
) IS 'Atomically adds or supersedes one farmer memory; execute only from trusted server code.';
