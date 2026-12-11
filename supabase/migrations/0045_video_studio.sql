-- Video Studio — agents make DRE-branded videos (AI voiceover or their own footage)
-- Every job must carry a DLD advertising permit number and the permit's QR image,
-- which go on the end card. Media lives in the private `video-studio` bucket.

-- ============================================================================
-- 1. video_studio_jobs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.video_studio_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  mode text NOT NULL CHECK (mode IN ('template', 'upload')),
  template text,
  title text NOT NULL,
  subtitle text,
  script text,
  voice_id text,
  voice_name text,
  aspect_ratio text NOT NULL DEFAULT '9:16' CHECK (aspect_ratio IN ('9:16', '1:1', '16:9')),
  agent_name text NOT NULL,
  agent_phone text,
  permit_number text NOT NULL,
  qr_path text NOT NULL,
  -- Uploaded clips / photos / audio (storage paths) and edit options
  inputs jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- Generated assets (voiceover path, card PNG paths, caption chunks)
  assets jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'preparing', 'ready_to_render', 'rendering', 'done', 'failed')),
  renderer text,
  render_id text,
  output_path text,
  poster_path text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_video_studio_jobs_workspace ON public.video_studio_jobs(workspace_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_video_studio_jobs_creator ON public.video_studio_jobs(created_by, created_at DESC);

DROP TRIGGER IF EXISTS trg_video_studio_jobs_updated_at ON public.video_studio_jobs;
CREATE TRIGGER trg_video_studio_jobs_updated_at
  BEFORE UPDATE ON public.video_studio_jobs
  FOR EACH ROW EXECUTE FUNCTION public.social_monitor_set_updated_at();

ALTER TABLE public.video_studio_jobs ENABLE ROW LEVEL SECURITY;

-- Agents see their own videos; workspace admins see everyone's.
DROP POLICY IF EXISTS "Members view own video jobs" ON public.video_studio_jobs;
CREATE POLICY "Members view own video jobs" ON public.video_studio_jobs FOR SELECT USING (
  created_by = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = video_studio_jobs.workspace_id AND wm.user_id = auth.uid() AND wm.role = 'admin'
  )
);

DROP POLICY IF EXISTS "Members create own video jobs" ON public.video_studio_jobs;
CREATE POLICY "Members create own video jobs" ON public.video_studio_jobs FOR INSERT WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id = video_studio_jobs.workspace_id AND wm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Members delete own video jobs" ON public.video_studio_jobs;
CREATE POLICY "Members delete own video jobs" ON public.video_studio_jobs FOR DELETE USING (
  created_by = auth.uid()
);

-- Status changes are written by the server (service role), so no UPDATE policy for users.
GRANT SELECT, INSERT, DELETE ON public.video_studio_jobs TO authenticated;

-- ============================================================================
-- 2. Private storage bucket. Agents upload into <workspace_id>/<user_id>/...
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('video-studio', 'video-studio', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Video studio upload own folder" ON storage.objects;
CREATE POLICY "Video studio upload own folder" ON storage.objects FOR INSERT TO authenticated WITH CHECK (
  bucket_id = 'video-studio'
  AND (storage.foldername(name))[2] = auth.uid()::text
  AND EXISTS (
    SELECT 1 FROM public.workspace_members wm
    WHERE wm.workspace_id::text = (storage.foldername(name))[1] AND wm.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Video studio read own folder" ON storage.objects;
CREATE POLICY "Video studio read own folder" ON storage.objects FOR SELECT TO authenticated USING (
  bucket_id = 'video-studio'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

-- ============================================================================
-- 3. Allow ElevenLabs (voiceovers) and Shotstack (rendering) keys in API Settings.
--    Keeps every provider the live constraint already allows, then adds the two.
-- ============================================================================
DO $$
DECLARE
  def text;
  existing text[];
  wanted text[];
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def
  FROM pg_constraint c
  WHERE c.conname = 'integration_credentials_provider_check'
    AND c.conrelid = 'public.integration_credentials'::regclass;

  IF def IS NULL THEN
    existing := NULL;
  ELSIF def ~ '\{' THEN
    -- written as ANY ('{a,b}'::text[])
    existing := string_to_array(substring(def FROM '\{([^}]*)\}'), ',');
  ELSE
    -- written as IN ('a', 'b') or ARRAY['a'::text, ...]
    existing := ARRAY(SELECT m[1] FROM regexp_matches(def, '''([a-z0-9_]+)''', 'g') AS m);
  END IF;

  wanted := ARRAY(
    SELECT DISTINCT p FROM unnest(
      COALESCE(existing, ARRAY['gemini', 'dubai_pulse', 'youtube', 'meta', 'tiktok', 'geniemap', 'google_maps', 'canva'])
      || ARRAY['elevenlabs', 'shotstack']
    ) AS p ORDER BY p
  );

  ALTER TABLE public.integration_credentials DROP CONSTRAINT IF EXISTS integration_credentials_provider_check;
  EXECUTE format(
    'ALTER TABLE public.integration_credentials ADD CONSTRAINT integration_credentials_provider_check CHECK (provider = ANY (%L::text[]))',
    wanted
  );
END $$;
