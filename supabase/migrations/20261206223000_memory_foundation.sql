-- Phase 2 memory foundation.
-- The seeded demo owner is for the mock-login prototype only. A server-side
-- function must select its ID from DEMO_MEMORY_FARMER_ID; never accept it from
-- a browser request. This does not provide production-grade user isolation.

CREATE TABLE public.memory_farmers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_kind TEXT NOT NULL CHECK (identity_kind IN ('demo', 'authenticated')),
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT memory_farmers_identity_matches_auth CHECK (
    (identity_kind = 'demo' AND auth_user_id IS NULL)
    OR (identity_kind = 'authenticated' AND auth_user_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX memory_farmers_auth_user_id_key
  ON public.memory_farmers (auth_user_id)
  WHERE auth_user_id IS NOT NULL;

-- Stable demo identifier for the prototype. ON CONFLICT does not overwrite
-- any existing owner record.
INSERT INTO public.memory_farmers (id, identity_kind, display_name)
VALUES (
  '00000000-0000-4000-8000-000000000001',
  'demo',
  'Kisaan Bandhu Demo Farmer'
)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE public.conversation_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.memory_farmers(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'completed', 'archived')),
  summary TEXT CHECK (summary IS NULL OR char_length(summary) <= 12000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  CONSTRAINT conversation_sessions_end_state CHECK (
    (status = 'active' AND ended_at IS NULL)
    OR (status IN ('completed', 'archived') AND ended_at IS NOT NULL)
  )
);

CREATE INDEX conversation_sessions_farmer_recent_idx
  ON public.conversation_sessions (farmer_id, updated_at DESC, id DESC);

CREATE TABLE public.conversation_messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id UUID NOT NULL
    REFERENCES public.conversation_sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL
    CHECK (char_length(btrim(content)) > 0 AND char_length(content) <= 20000),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX conversation_messages_session_recent_idx
  ON public.conversation_messages (session_id, created_at DESC, id DESC);

CREATE TABLE public.farmer_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  farmer_id UUID NOT NULL REFERENCES public.memory_farmers(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN (
    'profile',
    'preference',
    'land_field',
    'crop_history',
    'crop_cycle',
    'soil',
    'irrigation',
    'pest_disease',
    'treatment_outcome',
    'other'
  )),
  content TEXT NOT NULL
    CHECK (char_length(btrim(content)) > 0 AND char_length(content) <= 10000),
  source_type TEXT,
  source_ref TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(metadata) = 'object'),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'superseded', 'inactive')),
  superseded_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  superseded_at TIMESTAMPTZ,
  CONSTRAINT farmer_memories_owner_id_key UNIQUE (farmer_id, id),
  CONSTRAINT farmer_memories_not_self_superseded CHECK (
    superseded_by IS DISTINCT FROM id
  ),
  CONSTRAINT farmer_memories_supersession_state CHECK (
    (status = 'superseded' AND superseded_at IS NOT NULL)
    OR (
      status IN ('active', 'inactive')
      AND superseded_by IS NULL
      AND superseded_at IS NULL
    )
  ),
  CONSTRAINT farmer_memories_superseded_by_same_farmer
    FOREIGN KEY (farmer_id, superseded_by)
    REFERENCES public.farmer_memories (farmer_id, id)
    ON DELETE SET NULL (superseded_by)
);

CREATE UNIQUE INDEX farmer_memories_active_fact_key
  ON public.farmer_memories (
    farmer_id,
    category,
    lower(regexp_replace(btrim(content), '[[:space:]]+', ' ', 'g'))
  )
  WHERE status = 'active';

CREATE INDEX farmer_memories_owner_category_recent_idx
  ON public.farmer_memories (farmer_id, category, updated_at DESC)
  WHERE status = 'active';

CREATE INDEX farmer_memories_active_content_search_idx
  ON public.farmer_memories
  USING GIN (to_tsvector('simple', content))
  WHERE status = 'active';

CREATE FUNCTION public.set_memory_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER conversation_sessions_set_updated_at
  BEFORE UPDATE ON public.conversation_sessions
  FOR EACH ROW EXECUTE FUNCTION public.set_memory_updated_at();

CREATE TRIGGER farmer_memories_set_updated_at
  BEFORE UPDATE ON public.farmer_memories
  FOR EACH ROW EXECUTE FUNCTION public.set_memory_updated_at();

CREATE FUNCTION public.touch_conversation_session_from_message()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  UPDATE public.conversation_sessions
  SET updated_at = now()
  WHERE id = NEW.session_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER conversation_messages_touch_session
  AFTER INSERT ON public.conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.touch_conversation_session_from_message();

ALTER TABLE public.memory_farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversation_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farmer_memories ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.memory_farmers,
  public.conversation_sessions,
  public.conversation_messages,
  public.farmer_memories
FROM PUBLIC, anon;

GRANT SELECT ON TABLE public.memory_farmers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.conversation_sessions,
  public.conversation_messages,
  public.farmer_memories
TO authenticated;

GRANT ALL ON TABLE
  public.memory_farmers,
  public.conversation_sessions,
  public.conversation_messages,
  public.farmer_memories
TO service_role;

GRANT USAGE, SELECT ON SEQUENCE public.conversation_messages_id_seq
TO authenticated, service_role;

CREATE POLICY memory_farmers_read_own
  ON public.memory_farmers
  FOR SELECT TO authenticated
  USING (auth_user_id = (SELECT auth.uid()));

CREATE POLICY conversation_sessions_access_own
  ON public.conversation_sessions
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.memory_farmers AS farmer
      WHERE farmer.id = conversation_sessions.farmer_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.memory_farmers AS farmer
      WHERE farmer.id = conversation_sessions.farmer_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY conversation_messages_access_own
  ON public.conversation_messages
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.conversation_sessions AS session
      JOIN public.memory_farmers AS farmer
        ON farmer.id = session.farmer_id
      WHERE session.id = conversation_messages.session_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.conversation_sessions AS session
      JOIN public.memory_farmers AS farmer
        ON farmer.id = session.farmer_id
      WHERE session.id = conversation_messages.session_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY farmer_memories_access_own
  ON public.farmer_memories
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.memory_farmers AS farmer
      WHERE farmer.id = farmer_memories.farmer_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.memory_farmers AS farmer
      WHERE farmer.id = farmer_memories.farmer_id
        AND farmer.auth_user_id = (SELECT auth.uid())
    )
  );

COMMENT ON TABLE public.memory_farmers IS
  'Memory ownership anchor. The seeded demo owner is for mock-login demonstrations only; it is not production identity isolation.';
COMMENT ON TABLE public.conversation_sessions IS
  'Persistent STM session metadata and bounded-context summary. Application code should select only a recent message window.';
COMMENT ON TABLE public.conversation_messages IS
  'Persistent user and assistant turns belonging to a conversation session.';
COMMENT ON TABLE public.farmer_memories IS
  'Farmer-specific LTM facts. Agricultural knowledge-base documents are intentionally stored separately.';
COMMENT ON COLUMN public.farmer_memories.superseded_by IS
  'Replacement memory ID owned by the same farmer; populated when a fact is superseded.';
