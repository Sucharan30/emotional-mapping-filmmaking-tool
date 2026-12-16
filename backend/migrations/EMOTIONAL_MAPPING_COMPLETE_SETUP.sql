-- [DEPRECATED] DO NOT RUN THIS FILE FOR NEW OR REBUILT SETUPS.
-- Superseded by the single canonical setup script:
--   backend/supabase/EMOTIONAL_MAPPING_SETUP.sql

-- ==============================================================================
-- EMOTIONAL_MAPPING_COMPLETE_SETUP.sql
-- COMPLETE CONSOLIDATED DATABASE SETUP SCRIPT FOR EMOTIONAL MAPPING
--
-- PURPOSE:
-- Single, authoritative, idempotent SQL setup script for initializing or
-- upgrading a Supabase PostgreSQL database for the complete Emotional Mapping
-- application (Shot Designer, Audience Lens, and Psychology Experiments).
--
-- TARGET USER:
-- Can be executed by Sara on a new Supabase project OR on an existing database
-- that has partially executed earlier migrations.
--
-- GUARANTEES:
-- 1. 100% Non-destructive: Uses CREATE TABLE IF NOT EXISTS, ALTER TABLE ADD COLUMN
--    IF NOT EXISTS, and conditional DO $$ blocks. Existing rows and IDs are preserved.
-- 2. Respects live primary-key types:
--      - projects.id: UUID
--      - ai_usage.id: UUID
--      - scenes.id, shot_recommendations.id, knowledge_base.id: INT4 (Integer)
--      - personas.id, audience_feedback.id: INT4 (Integer)
--      - experiments.id, experiment_scenes.id, experiment_responses.id: INT4 (Integer)
-- 3. Hardened Security & RLS:
--      - Filmmakers can only view, update, and manage records they own (user_id = auth.uid()).
--      - Public survey participants can ONLY view active experiments and submit responses.
--      - Public participants CANNOT view, update, or delete filmmaker data or responses.
-- 4. Idempotent seeds: Cinematography knowledge base and default personas are
--    seeded using ON CONFLICT / WHERE NOT EXISTS checks.
--
-- EXECUTION INSTRUCTIONS:
-- 1. Open Supabase Dashboard -> SQL Editor -> New query.
-- 2. Paste this entire file and click "Run".
-- 3. Confirm output shows "Success. No rows returned".
-- ==============================================================================

-- ── 1. PostgreSQL Extensions ──────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";


-- ── 2. Helper Functions & Triggers ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;


-- ── 3. Table: PROJECTS (Module 1) ─────────────────────────────────────────────
-- Root workspace for filmmaking projects.
CREATE TABLE IF NOT EXISTS projects (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    name        TEXT NOT NULL,
    type        TEXT NOT NULL DEFAULT 'shot_design',
    description TEXT,
    created_at  TIMESTAMPTZ DEFAULT NOW(),
    updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- Reconcile if table was created in an earlier partial migration
ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS user_id     UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS type        TEXT NOT NULL DEFAULT 'shot_design',
    ADD COLUMN IF NOT EXISTS description TEXT,
    ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_projects_user_id ON projects (user_id);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_projects_updated_at') THEN
        CREATE TRIGGER trg_projects_updated_at
            BEFORE UPDATE ON projects
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;


-- ── 4. Table: KNOWLEDGE_BASE (Module 1) ───────────────────────────────────────
-- Curated repository of cinematography principles and framing techniques.
CREATE TABLE IF NOT EXISTS knowledge_base (
    id                    SERIAL PRIMARY KEY,
    technique_name        TEXT NOT NULL UNIQUE,
    category              TEXT NOT NULL,
    visual_characteristic TEXT NOT NULL,
    potential_emotions    TEXT[] NOT NULL DEFAULT '{}',
    context_note          TEXT NOT NULL,
    example_scene         TEXT,
    equipment_needs       TEXT,
    typical_complexity    TEXT NOT NULL DEFAULT 'Low',
    review_status         TEXT NOT NULL DEFAULT 'draft',
    source_note           TEXT,
    created_at            TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE knowledge_base
    ADD COLUMN IF NOT EXISTS equipment_needs    TEXT,
    ADD COLUMN IF NOT EXISTS typical_complexity TEXT NOT NULL DEFAULT 'Low',
    ADD COLUMN IF NOT EXISTS review_status      TEXT NOT NULL DEFAULT 'draft',
    ADD COLUMN IF NOT EXISTS source_note        TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_kb_review_status') THEN
        ALTER TABLE knowledge_base ADD CONSTRAINT chk_kb_review_status CHECK (review_status IN ('draft', 'reviewed'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_kb_complexity') THEN
        ALTER TABLE knowledge_base ADD CONSTRAINT chk_kb_complexity CHECK (typical_complexity IS NULL OR typical_complexity IN ('Low', 'Medium', 'High'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_knowledge_base_category ON knowledge_base (category);
CREATE INDEX IF NOT EXISTS idx_knowledge_base_review_status ON knowledge_base (review_status);
CREATE INDEX IF NOT EXISTS idx_knowledge_base_potential_emotions ON knowledge_base USING GIN (potential_emotions);

-- Seed foundational cinematography techniques
INSERT INTO knowledge_base (technique_name, category, visual_characteristic, potential_emotions, context_note, typical_complexity, review_status)
VALUES
    ('Close-Up (CU) - Emotional Intimacy', 'framing', 'Subject face fills 70-80% of frame with shallow depth of field', ARRAY['empathy', 'intimacy', 'vulnerability'], 'Brings audience directly into character emotional state; heightens micro-expressions.', 'Low', 'reviewed'),
    ('High Angle - Vulnerability & Diminution', 'angle', 'Camera looks down on subject from above eyeline', ARRAY['vulnerability', 'isolation', 'powerlessness'], 'Visually diminishes character authority; useful when character is overwhelmed by circumstances.', 'Low', 'reviewed'),
    ('Low Angle - Authority & Dominance', 'angle', 'Camera looks up at subject from below eyeline', ARRAY['power', 'intimidation', 'authority'], 'Elevates perceived stature and psychological dominance over counter-characters.', 'Low', 'reviewed'),
    ('Dutch Angle - Psychological Tension', 'angle', 'Canted camera horizon between 15-30 degrees', ARRAY['tension', 'disorientation', 'unease'], 'Signals psychological instability, moral disorientation, or impending crisis.', 'Low', 'reviewed'),
    ('Slow Push-In - Rising Suspense', 'movement', 'Slow, imperceptible dolly in towards subject', ARRAY['tension', 'suspense', 'focus'], 'Draws audience into escalating internal realization or unspoken threat.', 'Medium', 'reviewed'),
    ('Extreme Long Shot - Isolation', 'shot_type', 'Subject appears tiny against expansive, stark environment', ARRAY['isolation', 'detachment', 'alienation'], 'Emphasizes helplessness or vast existential solitude.', 'Low', 'reviewed'),
    ('Over-the-Shoulder (OTS) - Dialogic Friction', 'framing', 'Camera frames subject over second character shoulder with foreground blur', ARRAY['tension', 'empathy', 'confrontation'], 'Anchors perspective during high-stakes conversational conflict.', 'Low', 'reviewed')
ON CONFLICT (technique_name) DO NOTHING;


-- ── 5. Table: SCENES (Module 1 & 2) ───────────────────────────────────────────
-- Narrative scene units containing prompt context, budget constraints, and video data.
CREATE TABLE IF NOT EXISTS scenes (
    id                      SERIAL PRIMARY KEY,
    project_id              UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    description             TEXT NOT NULL,
    target_emotion          TEXT,
    character_focus         TEXT,
    production_budget       TEXT NOT NULL DEFAULT 'medium',
    budget_notes            TEXT,
    video_url               TEXT,
    video_storage_path      TEXT,
    video_processing_status TEXT NOT NULL DEFAULT 'none',
    video_error_message     TEXT,
    video_analysis          JSONB,
    experiment_group_id     INT,
    variant_label           TEXT,
    created_at              TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE scenes
    ADD COLUMN IF NOT EXISTS production_budget       TEXT NOT NULL DEFAULT 'medium',
    ADD COLUMN IF NOT EXISTS budget_notes            TEXT,
    ADD COLUMN IF NOT EXISTS video_url               TEXT,
    ADD COLUMN IF NOT EXISTS video_storage_path      TEXT,
    ADD COLUMN IF NOT EXISTS video_processing_status TEXT NOT NULL DEFAULT 'none',
    ADD COLUMN IF NOT EXISTS video_error_message     TEXT,
    ADD COLUMN IF NOT EXISTS video_analysis          JSONB,
    ADD COLUMN IF NOT EXISTS experiment_group_id     INT,
    ADD COLUMN IF NOT EXISTS variant_label           TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenes_production_budget') THEN
        ALTER TABLE scenes ADD CONSTRAINT chk_scenes_production_budget CHECK (production_budget IN ('low', 'medium', 'high'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenes_character_focus') THEN
        ALTER TABLE scenes ADD CONSTRAINT chk_scenes_character_focus CHECK (character_focus IS NULL OR character_focus IN ('character_a', 'character_b', 'neutral_observer'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenes_video_processing_status') THEN
        ALTER TABLE scenes ADD CONSTRAINT chk_scenes_video_processing_status CHECK (video_processing_status IN ('none', 'uploaded', 'processing', 'completed', 'failed'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_scenes_project_id ON scenes (project_id);
CREATE INDEX IF NOT EXISTS idx_scenes_video_status ON scenes (video_processing_status);


-- ── 6. Table: SHOT_RECOMMENDATIONS (Module 1) ─────────────────────────────────
-- AI-generated cinematography recommendations based on the knowledge base.
CREATE TABLE IF NOT EXISTS shot_recommendations (
    id                          SERIAL PRIMARY KEY,
    scene_id                    INT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    rank                        INT NOT NULL DEFAULT 1,
    perspective_name            TEXT NOT NULL,
    reasoning                   TEXT NOT NULL,
    visual_checklist            JSONB NOT NULL DEFAULT '[]',
    context_caveat              TEXT NOT NULL DEFAULT '',
    production_complexity_level TEXT NOT NULL,
    production_complexity_reason TEXT NOT NULL,
    budget_fit                  TEXT NOT NULL DEFAULT 'good_fit',
    budget_fit_reason           TEXT NOT NULL DEFAULT '',
    knowledge_base_ids          JSONB NOT NULL DEFAULT '[]',
    model_name                  TEXT,
    created_at                  TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE shot_recommendations
    ADD COLUMN IF NOT EXISTS rank                         INT NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS context_caveat               TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS budget_fit                   TEXT NOT NULL DEFAULT 'good_fit',
    ADD COLUMN IF NOT EXISTS budget_fit_reason            TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS knowledge_base_ids           JSONB NOT NULL DEFAULT '[]',
    ADD COLUMN IF NOT EXISTS model_name                   TEXT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shot_recs_budget_fit') THEN
        ALTER TABLE shot_recommendations ADD CONSTRAINT chk_shot_recs_budget_fit CHECK (budget_fit IN ('good_fit', 'stretch', 'beyond_budget'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_shot_recs_complexity') THEN
        ALTER TABLE shot_recommendations ADD CONSTRAINT chk_shot_recs_complexity CHECK (production_complexity_level IS NULL OR production_complexity_level IN ('Low', 'Medium', 'High'));
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_shot_recommendations_scene_id ON shot_recommendations (scene_id);


-- ── 7. Table: AI_USAGE (System & Rate Limits) ─────────────────────────────────
-- Audit log tracking daily AI API invocations per user.
CREATE TABLE IF NOT EXISTS ai_usage (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    feature       TEXT NOT NULL,
    model_name    TEXT,
    input_tokens  INT,
    output_tokens INT,
    created_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE ai_usage
    ALTER COLUMN user_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ai_usage_user_created ON ai_usage (user_id, created_at);


-- ── 8. Table: PERSONAS (Module 2: Audience Lens) ───────────────────────────────
-- Audience profiles used for predictive emotional response simulations.
CREATE TABLE IF NOT EXISTS personas (
    id               SERIAL PRIMARY KEY,
    name             TEXT NOT NULL,
    age_range        TEXT,
    region           TEXT,
    language         TEXT,
    cultural_context TEXT,
    film_familiarity TEXT,
    description      TEXT,
    created_at       TIMESTAMPTZ DEFAULT NOW()
);

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_personas_film_familiarity') THEN
        ALTER TABLE personas ADD CONSTRAINT chk_personas_film_familiarity CHECK (film_familiarity IS NULL OR film_familiarity IN ('Casual', 'Regular', 'Enthusiast'));
    END IF;
END $$;

-- Seed default diverse personas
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


-- ── 9. Table: AUDIENCE_FEEDBACK (Module 2: Audience Lens) ─────────────────────
-- Simulated persona feedback scores and qualitative reasoning.
CREATE TABLE IF NOT EXISTS audience_feedback (
    id                        SERIAL PRIMARY KEY,
    scene_id                  INT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    persona_id                INT REFERENCES personas(id) ON DELETE SET NULL,
    empathy_score             NUMERIC(3, 1),
    perceived_power_score     NUMERIC(3, 1),
    blame_score               NUMERIC(3, 1),
    emotional_intensity_score NUMERIC(3, 1),
    overall_interpretation    TEXT,
    reasoning                 TEXT,
    model_name                TEXT,
    created_at                TIMESTAMPTZ DEFAULT NOW()
);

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


-- ── 10. Table: EXPERIMENTS (Module 3: Psychology Experiments) ─────────────────
-- Structured psychological empirical studies created by filmmakers.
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

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_experiments_updated_at') THEN
        CREATE TRIGGER trg_experiments_updated_at
            BEFORE UPDATE ON experiments
            FOR EACH ROW
            EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;


-- ── 11. Table: EXPERIMENT_SCENES (Module 3: A/B Variant Testing) ──────────────
-- Junction table linking scene variations (A vs B) to experiments.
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


-- ── 12. Table: EXPERIMENT_RESPONSES (Module 3: Human Participant Data) ────────
-- Empirical participant Likert survey ratings (1-7).
CREATE TABLE IF NOT EXISTS experiment_responses (
    id                         SERIAL PRIMARY KEY,
    experiment_id              INT REFERENCES experiments(id) ON DELETE CASCADE,
    scene_id                   INT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    participant_code           TEXT NOT NULL,
    empathy_rating             NUMERIC(3, 1),
    perceived_power_rating     NUMERIC(3, 1),
    blame_rating               NUMERIC(3, 1),
    emotional_intensity_rating NUMERIC(3, 1),
    notes                      TEXT,
    submitted_at               TIMESTAMPTZ DEFAULT NOW()
);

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


-- ── 13. Row Level Security (RLS) & Access Policies ───────────────────────────
-- Enforce RLS across all tables
ALTER TABLE projects             ENABLE ROW LEVEL SECURITY;
ALTER TABLE scenes               ENABLE ROW LEVEL SECURITY;
ALTER TABLE shot_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_base       ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage             ENABLE ROW LEVEL SECURITY;
ALTER TABLE personas             ENABLE ROW LEVEL SECURITY;
ALTER TABLE audience_feedback    ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiments          ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiment_scenes    ENABLE ROW LEVEL SECURITY;
ALTER TABLE experiment_responses ENABLE ROW LEVEL SECURITY;

-- 13.1 PROJECTS: Filmmakers manage their own projects
DROP POLICY IF EXISTS projects_filmmaker_policy ON projects;
CREATE POLICY projects_filmmaker_policy ON projects
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- 13.2 SCENES: Filmmakers manage scenes in their projects; public can read scenes linked to active experiments
DROP POLICY IF EXISTS scenes_filmmaker_policy ON scenes;
CREATE POLICY scenes_filmmaker_policy ON scenes
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM projects
            WHERE projects.id = scenes.project_id
              AND projects.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM projects
            WHERE projects.id = scenes.project_id
              AND projects.user_id = auth.uid()
        )
    );

DROP POLICY IF EXISTS scenes_public_read_active_experiment ON scenes;
CREATE POLICY scenes_public_read_active_experiment ON scenes
    FOR SELECT
    TO anon, authenticated
    USING (
        EXISTS (
            SELECT 1 FROM experiment_scenes
            JOIN experiments ON experiment_scenes.experiment_id = experiments.id
            WHERE experiment_scenes.scene_id = scenes.id
              AND experiments.status = 'active'
        )
    );

-- 13.3 SHOT_RECOMMENDATIONS: Filmmakers access recommendations for scenes in their own projects
DROP POLICY IF EXISTS shot_recommendations_filmmaker_policy ON shot_recommendations;
CREATE POLICY shot_recommendations_filmmaker_policy ON shot_recommendations
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = shot_recommendations.scene_id
              AND projects.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM scenes
            JOIN projects ON scenes.project_id = projects.id
            WHERE scenes.id = shot_recommendations.scene_id
              AND projects.user_id = auth.uid()
        )
    );

-- 13.4 KNOWLEDGE_BASE: Public read-only reference data
DROP POLICY IF EXISTS knowledge_base_select_policy ON knowledge_base;
CREATE POLICY knowledge_base_select_policy ON knowledge_base
    FOR SELECT
    USING (true);

-- 13.5 AI_USAGE: Filmmakers access their own usage logs
DROP POLICY IF EXISTS ai_usage_filmmaker_policy ON ai_usage;
CREATE POLICY ai_usage_filmmaker_policy ON ai_usage
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- 13.6 PERSONAS: Public read-only reference data
DROP POLICY IF EXISTS personas_select_policy ON personas;
CREATE POLICY personas_select_policy ON personas
    FOR SELECT
    USING (true);

-- 13.7 AUDIENCE_FEEDBACK: Authenticated filmmakers access feedback for scenes in their OWN projects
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

-- 13.8 EXPERIMENTS: Filmmakers manage own experiments; public can ONLY view active experiments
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

-- 13.9 EXPERIMENT_SCENES: Filmmakers manage variants; public can view variants of active experiments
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

-- 13.10 EXPERIMENT_RESPONSES:
--       - Filmmakers view survey responses for scenes in their own projects
--       - Anonymous study participants (anon & authenticated) can ONLY insert responses for active experiments
--       - Public participants CANNOT view, update, or delete any participant ratings.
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
