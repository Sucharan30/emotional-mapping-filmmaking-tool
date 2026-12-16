-- [DEPRECATED] DO NOT RUN THIS FILE FOR NEW OR REBUILT SETUPS.
-- Superseded by the single canonical setup script:
--   backend/supabase/EMOTIONAL_MAPPING_SETUP.sql

-- ==============================================================================
-- 006_complete_audience_lens_experiments.sql
-- COMPLETE RECONCILIATION MIGRATION FOR EXISTING SUPABASE DATABASE
--
-- PURPOSE:
-- Brings the live Supabase PostgreSQL database cleanly into sync with all
-- SQLAlchemy models across Module 1 (Shot Designer), Module 2 (Audience Lens),
-- and Module 3 (Psychology Experiments & Empirical Analysis), INCLUDING nullable
-- ownership fields so local/dev auth-free execution never violates FKs.
--
-- VERIFIED DIFFERENCES ADDRESSED AGAINST LIVE DATABASE:
--   1. ai_usage.user_id: Drop NOT NULL so local auth-free AI usage tracking works
--      with user_id = NULL without dummy UUIDs.
--   2. scenes: Add video_storage_path, video_processing_status, video_error_message
--      (+ status CHECK constraint and index) missing in live DB.
--   3. personas: Add chk_personas_film_familiarity check constraint safely and
--      idempotently seed 5 personas if missing.
--   4. experiments: Create missing table (user_id UUID NULL referencing
--      auth.users(id) ON DELETE SET NULL so auth-free runs succeed now and
--      Supabase Auth can be re-enabled cleanly later).
--   5. experiment_scenes: Create missing A/B variant junction table referencing
--      experiments(id) [INT] and scenes(id) [INT].
--   6. audience_feedback: Add missing model_name column + Likert 1-7 checks + indexes.
--   7. experiment_responses: Add missing nullable experiment_id FK + notes column
--      + Likert 1-7 checks + indexes.
--   8. RLS policies: Keep RLS enabled on all tables with fine-grained policies
--      for future Supabase Auth restoration and anonymous public survey intake.
--      (Backend SQLAlchemy connects via DATABASE_URL bypassing RLS.)
--
-- EXECUTION:
-- Do NOT execute automatically without explicit approval.
-- Review and run manually in: Supabase Dashboard -> SQL Editor -> New query
-- ==============================================================================

-- ── 1. Extension ──────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ── 2. Helper Function for Automatic updated_at Triggers ──────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ── 3. Reconcile PROJECTS & AI_USAGE for Optional Ownership (No Dummy UUIDs) ──
-- projects.user_id is already nullable in live DB referencing auth.users(id).
-- Ensure type column has safe default for future inserts:
ALTER TABLE projects
    ALTER COLUMN type SET DEFAULT 'shot_design';

-- Ensure projects.user_id allows NULL (idempotent):
ALTER TABLE projects
    ALTER COLUMN user_id DROP NOT NULL;

-- ai_usage.user_id was created NOT NULL in 001/005; drop NOT NULL so local
-- auth-free runs can log AI usage with user_id = NULL instead of fake UUIDs:
ALTER TABLE ai_usage
    ALTER COLUMN user_id DROP NOT NULL;


-- ── 4. Reconcile Existing SCENES Table for Video Ingestion ────────────────────
-- Live DB already has: id (int4), project_id (uuid), description, target_emotion,
-- character_focus, video_url, video_analysis, experiment_group_id, variant_label,
-- created_at, production_budget, budget_notes.
-- Add the missing video tracking columns safely:
ALTER TABLE scenes
    ADD COLUMN IF NOT EXISTS video_url               TEXT,
    ADD COLUMN IF NOT EXISTS video_storage_path      TEXT,
    ADD COLUMN IF NOT EXISTS video_processing_status TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS video_error_message     TEXT,
    ADD COLUMN IF NOT EXISTS video_analysis          JSONB,
    ADD COLUMN IF NOT EXISTS experiment_group_id     INT,
    ADD COLUMN IF NOT EXISTS variant_label           TEXT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenes_video_processing_status'
    ) THEN
        ALTER TABLE scenes
            ADD CONSTRAINT chk_scenes_video_processing_status
            CHECK (video_processing_status IN ('none', 'uploaded', 'processing', 'completed', 'failed'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_scenes_video_status
    ON scenes (video_processing_status);


-- ── 5. Reconcile Existing PERSONAS Table ──────────────────────────────────────
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'chk_personas_film_familiarity'
    ) THEN
        ALTER TABLE personas
            ADD CONSTRAINT chk_personas_film_familiarity
            CHECK (film_familiarity IS NULL OR film_familiarity IN ('Casual', 'Regular', 'Enthusiast'));
    END IF;
END $$;

-- Seed representative personas only if not already present (live DB has all 5)
INSERT INTO personas (name, age_range, region, language, cultural_context, film_familiarity, description)
SELECT 'Maya Lin', '22-28', 'North America (Urban)', 'English', 'Contemporary independent cinema viewer; attends film festivals; values character nuance and subtext.', 'Enthusiast', 'Attuned to visual composition, camera movement intentionality, and subtle performance cues.'
WHERE NOT EXISTS (SELECT 1 FROM personas WHERE name = 'Maya Lin');

INSERT INTO personas (name, age_range, region, language, cultural_context, film_familiarity, description)
SELECT 'David O''Connor', '35-45', 'Western Europe', 'English', 'Mainstream drama and thriller viewer; values clear narrative pacing and emotional catharsis.', 'Regular', 'Focuses primarily on character motivations, moral dilemmas, and storyline coherence.'
WHERE NOT EXISTS (SELECT 1 FROM personas WHERE name = 'David O''Connor');

INSERT INTO personas (name, age_range, region, language, cultural_context, film_familiarity, description)
SELECT 'Priya Sharma', '28-34', 'South Asia (Metropolitan)', 'Hindi, English', 'Multilingual consumer of global cinema and Indian narrative cinema; sensitive to family power dynamics.', 'Regular', 'Deeply receptive to interpersonal empathy, emotional vulnerability, and hierarchical tension.'
WHERE NOT EXISTS (SELECT 1 FROM personas WHERE name = 'Priya Sharma');

INSERT INTO personas (name, age_range, region, language, cultural_context, film_familiarity, description)
SELECT 'Carlos Mendez', '50-60', 'Latin America', 'Spanish, English', 'Appreciates classical cinema and character-driven historical narratives; values emotional authenticity.', 'Casual', 'Reacts strongly to body language, perceived authority, and moral accountability.'
WHERE NOT EXISTS (SELECT 1 FROM personas WHERE name = 'Carlos Mendez');

INSERT INTO personas (name, age_range, region, language, cultural_context, film_familiarity, description)
SELECT 'Aiko Tanaka', '19-24', 'East Asia', 'Japanese, English', 'Digital-native visual consumer; deeply engaged with visual atmosphere, psychological horror, and mood-driven media.', 'Enthusiast', 'Particularly perceptive of claustrophobic framing, sound-visual synchrony, and unspoken tension.'
WHERE NOT EXISTS (SELECT 1 FROM personas WHERE name = 'Aiko Tanaka');


-- ── 6. Create Missing EXPERIMENTS Table ───────────────────────────────────────
-- user_id is NULLABLE referencing auth.users(id) ON DELETE SET NULL so
-- auth-free development runs succeed cleanly while preserving future auth support.
CREATE TABLE IF NOT EXISTS experiments (
    id             SERIAL PRIMARY KEY,
    user_id        UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
    project_id     UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    title          TEXT NOT NULL,
    description    TEXT,
    hypothesis     TEXT,
    status         TEXT NOT NULL DEFAULT 'draft',
    public_code    TEXT NOT NULL UNIQUE,
    created_at     TIMESTAMPTZ DEFAULT NOW(),
    updated_at     TIMESTAMPTZ DEFAULT NOW()
);

-- Ensure user_id is nullable if table existed from an earlier draft
ALTER TABLE experiments
    ALTER COLUMN user_id DROP NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_experiments_status') THEN
        ALTER TABLE experiments ADD CONSTRAINT chk_experiments_status CHECK (status IN ('draft', 'active', 'closed'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_experiments_project_id ON experiments (project_id);
CREATE INDEX IF NOT EXISTS idx_experiments_user_id ON experiments (user_id);
CREATE INDEX IF NOT EXISTS idx_experiments_public_code ON experiments (public_code);


-- ── 7. Create Missing EXPERIMENT_SCENES Table (A/B Testing Junction) ──────────
CREATE TABLE IF NOT EXISTS experiment_scenes (
    id             SERIAL PRIMARY KEY,
    experiment_id  INT NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    scene_id       INT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    variant_label  TEXT NOT NULL DEFAULT 'A',
    notes          TEXT,
    created_at     TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_exp_scene UNIQUE (experiment_id, scene_id),
    CONSTRAINT uq_exp_variant UNIQUE (experiment_id, variant_label)
);

CREATE INDEX IF NOT EXISTS idx_experiment_scenes_exp_id ON experiment_scenes (experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_scenes_scene_id ON experiment_scenes (scene_id);


-- ── 8. Reconcile Existing AUDIENCE_FEEDBACK Table ─────────────────────────────
-- Live DB already has integer id, scene_id, persona_id, scores, text fields.
-- Add missing model_name column:
ALTER TABLE audience_feedback
    ADD COLUMN IF NOT EXISTS model_name TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_empathy') THEN
        ALTER TABLE audience_feedback ADD CONSTRAINT chk_feedback_empathy CHECK (empathy_score IS NULL OR empathy_score BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_power') THEN
        ALTER TABLE audience_feedback ADD CONSTRAINT chk_feedback_power CHECK (perceived_power_score IS NULL OR perceived_power_score BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_blame') THEN
        ALTER TABLE audience_feedback ADD CONSTRAINT chk_feedback_blame CHECK (blame_score IS NULL OR blame_score BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_feedback_intensity') THEN
        ALTER TABLE audience_feedback ADD CONSTRAINT chk_feedback_intensity CHECK (emotional_intensity_score IS NULL OR emotional_intensity_score BETWEEN 1 AND 7);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_audience_feedback_scene_id ON audience_feedback (scene_id);
CREATE INDEX IF NOT EXISTS idx_audience_feedback_persona_id ON audience_feedback (persona_id);


-- ── 9. Reconcile Existing EXPERIMENT_RESPONSES Table ───────────────────────────
-- Add missing nullable experiment_id FK and qualitative notes column:
ALTER TABLE experiment_responses
    ADD COLUMN IF NOT EXISTS experiment_id INT REFERENCES experiments(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS notes         TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_response_empathy') THEN
        ALTER TABLE experiment_responses ADD CONSTRAINT chk_response_empathy CHECK (empathy_rating IS NULL OR empathy_rating BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_response_power') THEN
        ALTER TABLE experiment_responses ADD CONSTRAINT chk_response_power CHECK (perceived_power_rating IS NULL OR perceived_power_rating BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_response_blame') THEN
        ALTER TABLE experiment_responses ADD CONSTRAINT chk_response_blame CHECK (blame_rating IS NULL OR blame_rating BETWEEN 1 AND 7);
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_response_intensity') THEN
        ALTER TABLE experiment_responses ADD CONSTRAINT chk_response_intensity CHECK (emotional_intensity_rating IS NULL OR emotional_intensity_rating BETWEEN 1 AND 7);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_experiment_responses_exp_id ON experiment_responses (experiment_id);
CREATE INDEX IF NOT EXISTS idx_experiment_responses_scene_id ON experiment_responses (scene_id);
CREATE INDEX IF NOT EXISTS idx_experiment_responses_participant ON experiment_responses (participant_code);


-- ── 10. Trigger for EXPERIMENTS updated_at ─────────────────────────────────────
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger WHERE tgname = 'trg_experiments_updated_at'
    ) THEN
        CREATE TRIGGER trg_experiments_updated_at
            BEFORE UPDATE ON experiments
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;


-- ── 11. Row Level Security (RLS) & Access Policies ────────────────────────────
-- Keep RLS enabled. Backend connects via DATABASE_URL and enforces app logic.
-- Policies below protect direct Supabase REST access while preparing clean
-- authenticated ownership rules for when Supabase Auth is re-enabled later.
ALTER TABLE personas             ENABLE ROW LEVEL SECURITY;
ALTER TABLE audience_feedback    ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiment_scenes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiment_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS personas_select_policy ON personas;
CREATE POLICY personas_select_policy ON personas
    FOR SELECT
    USING (true);

DROP POLICY IF EXISTS audience_feedback_filmmaker_policy ON audience_feedback;
CREATE POLICY audience_feedback_filmmaker_policy ON audience_feedback
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = audience_feedback.scene_id
              AND projects.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = audience_feedback.scene_id
              AND projects.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS experiments_filmmaker_manage ON experiments;
CREATE POLICY experiments_filmmaker_manage ON experiments
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS experiments_public_read_active ON experiments;
CREATE POLICY experiments_public_read_active ON experiments
    FOR SELECT
    TO anon, authenticated
    USING (status = 'active');

DROP POLICY IF EXISTS experiment_scenes_filmmaker_manage ON experiment_scenes;
CREATE POLICY experiment_scenes_filmmaker_manage ON experiment_scenes
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM experiments
            WHERE experiments.id = experiment_scenes.experiment_id
              AND experiments.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM experiments
            WHERE experiments.id = experiment_scenes.experiment_id
              AND experiments.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS experiment_scenes_public_read_active ON experiment_scenes;
CREATE POLICY experiment_scenes_public_read_active ON experiment_scenes
    FOR SELECT
    TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1 FROM experiments
            WHERE experiments.id = experiment_scenes.experiment_id
              AND experiments.status = 'active'
        )
    );

DROP POLICY IF EXISTS experiment_responses_filmmaker_select ON experiment_responses;
CREATE POLICY experiment_responses_filmmaker_select ON experiment_responses
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = experiment_responses.scene_id
              AND projects.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS experiment_responses_filmmaker_delete ON experiment_responses;
CREATE POLICY experiment_responses_filmmaker_delete ON experiment_responses
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = experiment_responses.scene_id
              AND projects.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS experiment_responses_public_insert ON experiment_responses;
CREATE POLICY experiment_responses_public_insert ON experiment_responses
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM experiment_scenes
            JOIN experiments ON experiment_scenes.experiment_id = experiments.id
            WHERE experiment_scenes.scene_id = experiment_responses.scene_id
              AND (experiment_responses.experiment_id IS NULL OR experiment_scenes.experiment_id = experiment_responses.experiment_id)
              AND experiments.status = 'active'
        )
    );
