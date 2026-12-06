-- Phase 5: bounded STM summaries with an atomic lease to avoid duplicate work.
-- This migration is intentionally not applied automatically.

ALTER TABLE public.conversation_sessions
  ADD COLUMN IF NOT EXISTS summary_through_message_id BIGINT,
  ADD COLUMN IF NOT EXISTS summary_lock_token UUID,
  ADD COLUMN IF NOT EXISTS summary_lock_expires_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS conversation_messages_session_id_idx
  ON public.conversation_messages (session_id, id);

CREATE FUNCTION public.claim_conversation_summary(
  p_session_id UUID,
  p_farmer_id UUID,
  p_lock_token UUID
)
RETURNS TABLE(session_summary TEXT, summary_through_message_id BIGINT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_summary TEXT;
  v_through_message_id BIGINT;
BEGIN
  UPDATE public.conversation_sessions AS session
  SET summary_lock_token = p_lock_token,
      summary_lock_expires_at = now() + interval '3 minutes'
  WHERE session.id = p_session_id
    AND session.farmer_id = p_farmer_id
    AND session.status = 'active'
    AND (
      session.summary_lock_expires_at IS NULL
      OR session.summary_lock_expires_at <= now()
    )
  RETURNING session.summary, session.summary_through_message_id
  INTO v_summary, v_through_message_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT v_summary, v_through_message_id;
END;
$$;

CREATE FUNCTION public.complete_conversation_summary(
  p_session_id UUID,
  p_farmer_id UUID,
  p_lock_token UUID,
  p_expected_through_message_id BIGINT,
  p_summary TEXT,
  p_through_message_id BIGINT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated_id UUID;
BEGIN
  IF p_summary IS NULL
    OR char_length(btrim(p_summary)) = 0
    OR char_length(p_summary) > 12000
    OR p_through_message_id IS NULL
    OR p_through_message_id <= COALESCE(p_expected_through_message_id, 0)
    OR NOT EXISTS (
      SELECT 1
      FROM public.conversation_messages AS message
      WHERE message.id = p_through_message_id
        AND message.session_id = p_session_id
        AND message.role = 'assistant'
    )
  THEN
    RETURN FALSE;
  END IF;

  UPDATE public.conversation_sessions AS session
  SET summary = p_summary,
      summary_through_message_id = p_through_message_id,
      summary_lock_token = NULL,
      summary_lock_expires_at = NULL
  WHERE session.id = p_session_id
    AND session.farmer_id = p_farmer_id
    AND session.status = 'active'
    AND session.summary_lock_token = p_lock_token
    AND session.summary_through_message_id
      IS NOT DISTINCT FROM p_expected_through_message_id
  RETURNING session.id INTO v_updated_id;

  RETURN v_updated_id IS NOT NULL;
END;
$$;

CREATE FUNCTION public.release_conversation_summary(
  p_session_id UUID,
  p_farmer_id UUID,
  p_lock_token UUID
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_updated_id UUID;
BEGIN
  UPDATE public.conversation_sessions AS session
  SET summary_lock_token = NULL,
      summary_lock_expires_at = NULL
  WHERE session.id = p_session_id
    AND session.farmer_id = p_farmer_id
    AND session.summary_lock_token = p_lock_token
  RETURNING session.id INTO v_updated_id;

  RETURN v_updated_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_conversation_summary(UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.complete_conversation_summary(UUID, UUID, UUID, BIGINT, TEXT, BIGINT)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_conversation_summary(UUID, UUID, UUID)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_conversation_summary(UUID, UUID, UUID)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_conversation_summary(UUID, UUID, UUID, BIGINT, TEXT, BIGINT)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.release_conversation_summary(UUID, UUID, UUID)
  TO service_role;
