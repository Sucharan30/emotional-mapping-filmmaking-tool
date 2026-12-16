# Migration Decision Document — Reconciled Live Schema Audit

**File:** `backend/migrations/MIGRATION_DECISION_DOC.md`  
**Date:** November 2026 (Updated after complete live catalog diagnostic verification)  
**Target Modules:** Milestone 2 (Audience Lens) & Milestone 3 (Psychology Experiments)  

---

## 1. Executive Summary & Verification Status

The user has executed `inspect_existing_schema.sql` against the live Supabase PostgreSQL database and provided full catalog diagnostic results for:
- **Query 1 & 2:** Column definitions, data types, nullability, defaults, and row counts.
- **Query 3:** Primary key constraints and column data types.
- **Query 4:** Foreign key constraints, target tables/columns, and action rules.
- **Query 6:** Existing database indexes.
- **Query 7:** Row Level Security (RLS) activation status and policies.

### Verification Outcome
Every primary key type, foreign key relationship, and index in the database is now confirmed. Migration `006_complete_audience_lens_experiments.sql` has been finalized and verified against this live catalog.

---

## 2. Confirmed Live Database Catalog vs. Final Codebase Reconciliation

### A. Primary Keys (Confirmed from Query 3)
| Table | Primary Key Column | Data Type | Constraint Name | Status in Codebase |
| :--- | :--- | :--- | :--- | :--- |
| `projects` | `id` | `UUID` | `projects_pkey` | 100% Preserved |
| `ai_usage` | `id` | `UUID` | `ai_usage_pkey` | 100% Preserved |
| `scenes` | `id` | `INTEGER` (int4) | `scenes_pkey` | 100% Preserved |
| `shot_recommendations` | `id` | `INTEGER` (int4) | `shot_recommendations_pkey` | 100% Preserved |
| `knowledge_base` | `id` | `INTEGER` (int4) | `knowledge_base_pkey` | 100% Preserved |
| `personas` | `id` | `INTEGER` (int4) | `personas_pkey` | 100% Preserved |
| `audience_feedback` | `id` | `INTEGER` (int4) | `audience_feedback_pkey` | 100% Preserved |
| `experiment_responses` | `id` | `INTEGER` (int4) | `experiment_responses_pkey` | 100% Preserved |

*Decision:* All integer primary keys (`INT4`) and UUID primary keys are strictly preserved. No primary keys were modified.

---

### B. Foreign Keys (Confirmed from Query 4)
| Foreign Table & Column | Primary Table & Column | Action Rules | Constraint Name | Reconciliation Action |
| :--- | :--- | :--- | :--- | :--- |
| `scenes.project_id` (UUID) | `projects.id` (UUID) | NO ACTION | `scenes_project_id_fkey` | Preserved untouched |
| `shot_recommendations.scene_id` (INT) | `scenes.id` (INT) | NO ACTION | `shot_recommendations_scene_id_fkey` | Preserved untouched |
| `audience_feedback.persona_id` (INT) | `personas.id` (INT) | NO ACTION | `audience_feedback_persona_id_fkey` | Preserved untouched |
| `audience_feedback.scene_id` (INT) | `scenes.id` (INT) | NO ACTION | `audience_feedback_scene_id_fkey` | Preserved untouched |
| `experiment_responses.scene_id` (INT) | `scenes.id` (INT) | NO ACTION | `experiment_responses_scene_id_fkey` | Preserved untouched |

*Decision:* Because the foreign keys on `audience_feedback` and `experiment_responses.scene_id` already exist in the live database, Migration 006 **does NOT recreate or drop them**. Only new relationships (`experiment_responses.experiment_id`, `experiments.project_id`, `experiment_scenes.experiment_id`, `experiment_scenes.scene_id`) are defined with matching types.

---

### C. Column Names & Data Preservation (Confirmed from Query 2)

#### 1. `audience_feedback`
- **Confirmed Columns:** `id`, `scene_id`, `persona_id`, `empathy_score`, `perceived_power_score`, `blame_score`, `emotional_intensity_score`, `overall_interpretation`, `reasoning`, `created_at`.
- **Preservation:** The live database uses `_score`. All schemas (`AudienceFeedbackResponse`), models (`models.AudienceFeedback`), and services (`services/audience_lens.py`) strictly retain `_score`.
- **Added Column:** `model_name` (nullable `TEXT`), added safely via `ALTER TABLE audience_feedback ADD COLUMN IF NOT EXISTS model_name TEXT;`. Existing rows remain intact.

#### 2. `experiment_responses`
- **Confirmed Columns:** `id`, `scene_id`, `participant_code`, `empathy_rating`, `perceived_power_rating`, `blame_rating`, `emotional_intensity_rating`, `submitted_at`.
- **Preservation:** The live database uses `_rating` and `submitted_at`. All schemas (`ParticipantVariantRating`), models (`models.ExperimentResponse`), and services (`services/public_surveys.py`, `services/statistics.py`) strictly retain `_rating` and `submitted_at`.
- **Added Columns:**
  - `experiment_id` (`INT REFERENCES experiments(id) ON DELETE CASCADE`, nullable).
  - `notes` (`TEXT`, nullable).
  - Making `experiment_id` nullable guarantees that existing rows in the live database will not violate NOT NULL constraints.
  - Queries in `services/statistics.py` search by `ExperimentResponse.experiment_id == exp_id OR ExperimentResponse.scene_id.in_(linked_scene_ids)` so existing live responses are seamlessly included in experiment analysis.

#### 3. `scenes` (Reconciliation of Video Ingestion & Experiment Fields)
- **Added Columns (Safely via ALTER TABLE ... ADD COLUMN IF NOT EXISTS):**
  - `video_url` (`TEXT`): Public/accessible video asset URL.
  - `video_storage_path` (`TEXT`): Bucket relative storage path (`scenes/{id}_{uuid}.mp4`).
  - `video_processing_status` (`TEXT NOT NULL DEFAULT 'none'` with check constraint).
  - `video_error_message` (`TEXT`): Diagnostics if multimodal video ingestion fails.
  - `video_analysis` (`JSONB`): Structured visual insights produced by Gemini 3.8/2.0 Flash.
  - `experiment_group_id` (`INT`), `variant_label` (`TEXT`): Direct linking fields.

---

### D. New Tables (Confirmed Absent in Live DB)
1. **`experiments`**:
   - `id SERIAL PRIMARY KEY` (INT)
   - `user_id UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL` (nullable so auth-free local development can store `user_id = NULL` without violating FK constraints, while preserving future Supabase Auth ownership)
   - `project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE`
   - `title TEXT NOT NULL`, `description TEXT`, `hypothesis TEXT`
   - `status TEXT NOT NULL DEFAULT 'draft'` (check: draft, active, closed)
   - `public_code TEXT NOT NULL UNIQUE`
   - `created_at TIMESTAMPTZ`, `updated_at TIMESTAMPTZ`
   - Also reconciles legacy NOT NULL columns for local auth-free compatibility: `ALTER TABLE projects ALTER COLUMN user_id DROP NOT NULL`, `ALTER TABLE projects ALTER COLUMN type SET DEFAULT 'shot_design'`, and `ALTER TABLE ai_usage ALTER COLUMN user_id DROP NOT NULL`.
2. **`experiment_scenes`**:
   - `id SERIAL PRIMARY KEY` (INT)
   - `experiment_id INT NOT NULL REFERENCES experiments(id) ON DELETE CASCADE`
   - `scene_id INT NOT NULL REFERENCES scenes(id) ON DELETE CASCADE`
   - `variant_label TEXT NOT NULL DEFAULT 'A'`
   - `notes TEXT`, `created_at TIMESTAMPTZ`
   - Constraints: `uq_exp_scene UNIQUE (experiment_id, scene_id)`, `uq_exp_variant UNIQUE (experiment_id, variant_label)`

---

### E. Indexes (Confirmed from Query 6)
Query 6 confirmed that no secondary indexes existed on `audience_feedback` or `experiment_responses`. Migration 006 safely adds the following with `CREATE INDEX IF NOT EXISTS`:
- `idx_scenes_video_status` ON `scenes (video_processing_status)`
- `idx_experiments_project_id` ON `experiments (project_id)`
- `idx_experiments_user_id` ON `experiments (user_id)`
- `idx_experiments_public_code` ON `experiments (public_code)`
- `idx_experiment_scenes_exp_id` ON `experiment_scenes (experiment_id)`
- `idx_experiment_scenes_scene_id` ON `experiment_scenes (scene_id)`
- `idx_audience_feedback_scene_id` ON `audience_feedback (scene_id)`
- `idx_audience_feedback_persona_id` ON `audience_feedback (persona_id)`
- `idx_experiment_responses_exp_id` ON `experiment_responses (experiment_id)`
- `idx_experiment_responses_scene_id` ON `experiment_responses (scene_id)`
- `idx_experiment_responses_participant` ON `experiment_responses (participant_code)`

---

### F. Row Level Security & Access Policies (Confirmed from Query 7)
Query 7 confirmed that `rowsecurity = true` is already enabled on all existing tables. Migration 006 and the consolidated setup script ensure that RLS remains enabled on all tables and creates fine-grained, secure, idempotent policies:

1. **`personas`**:
   - `personas_select_policy`: Read-only public access (`FOR SELECT USING (true)`).
2. **`audience_feedback`**:
   - `audience_feedback_filmmaker_policy`: Authenticated filmmakers can select and insert feedback for scenes in their OWN projects (`projects.user_id = auth.uid()`).
3. **`experiments`**:
   - `experiments_filmmaker_manage`: Filmmakers have full CRUD access strictly to their OWN experiments (`user_id = auth.uid()`).
   - `experiments_public_read_active`: Public survey participants (`anon` and `authenticated`) can view experiments ONLY when `status = 'active'`.
4. **`experiment_scenes`**:
   - `experiment_scenes_filmmaker_manage`: Filmmakers have full CRUD access to scene variants for their experiments.
   - `experiment_scenes_public_read_active`: Public participants can view scene variants for active experiments.
5. **`experiment_responses`**:
   - `experiment_responses_filmmaker_select`: Filmmakers can view participant responses for scenes in their projects.
   - `experiment_responses_public_insert`: Anonymous participants (`anon` and `authenticated`) can submit survey responses for active experiments. Public users cannot view others' responses or update/delete data.

**Security Hardening Note:** All RLS policies strictly use `user_id = auth.uid()` without any unsafe `OR user_id IS NULL` fallbacks for direct Supabase `anon`/`authenticated` clients. `DROP POLICY IF EXISTS ...; CREATE POLICY ...;` is used to prevent duplicate or conflicting policies. During local auth-free development (`AUTH_MODE=disabled`), FastAPI connects over the backend database URI and leaves `user_id` as `NULL` rather than inserting a dummy UUID.

---

## 3. Single Consolidated Script for Sara

For clean onboarding or deploying to a fresh Supabase project, a single consolidated script has been created:
- 📂 [backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql)
- 📖 [backend/migrations/DATABASE_SETUP_README.md](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/backend/migrations/DATABASE_SETUP_README.md)

This consolidates the complete database architecture across all 3 modules into one idempotent script that handles both fresh databases and partially migrated databases.

---

## 4. Remaining Assumptions

There are **zero unverified database schema assumptions** remaining.
All table names, column names, data types, primary keys, foreign keys, indexes, and RLS states have been verified directly against the live Supabase PostgreSQL catalog.

The only external prerequisite outside the database schema is:
- **Supabase Storage Bucket:** The `scene-videos` bucket must be created in the Supabase Dashboard under **Storage -> New Bucket** (Public: OFF / Private, 100 MB file limit).

---

## 5. Manual Execution Order For You

To complete setup, execute the following steps in order:

### Step 1: Run Migration in Supabase
1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. If upgrading the existing database, run:
   - `backend/migrations/006_complete_audience_lens_experiments.sql`
   Or if configuring a fresh database from scratch (e.g. for Sara), run:
   - `backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql`
3. Paste the contents into the SQL Editor and click **Run**.
4. Confirm that the output shows `Success. No rows returned`.

### Step 2: Create the Storage Bucket in Supabase
1. In the Supabase Dashboard, go to **Storage**.
2. Click **New bucket**.
3. Bucket name: `scene-videos`
4. Keep **Public bucket** toggled `OFF` (**Private**). The backend serves short-lived signed URLs for authorized studio playback and active public surveys.
5. Set **File size limit** to `100 MB` (or leave default).
6. Click **Save bucket**.

### Step 3: Install Backend Dependencies
In your local terminal (with virtual environment active):
```powershell
pip install -r backend/requirements.txt
```

### Step 4: Start the Backend Server
```powershell
cd backend
uvicorn main:app --reload
```
Navigate to `http://127.0.0.1:8000/docs` in your browser to view and test all endpoints across Modules 1, 2, and 3.
