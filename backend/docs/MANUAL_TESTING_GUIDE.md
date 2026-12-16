# Step-by-Step Manual Testing Guide — Complete Backend

This practical testing guide is designed for you to manually configure, execute migrations, start the server, and test every endpoint across all three modules using **Swagger UI** (`http://127.0.0.1:8000/docs`).

> [!NOTE]
> All files have been prepared by inspection only. No automated tests, commands, or migrations were run. Follow each numbered step below in sequence.

---

## 1. Environment Setup & Dependency Installation

### Step 1.1: Activate Python Virtual Environment
Open PowerShell or Command Prompt from the project root:

```powershell
cd "d:\CreatED\Emotional Mapping Film Making tool"
.\venv\Scripts\Activate.ps1
```

### Step 1.2: Install Required Dependencies
Install the latest declared dependencies (including NumPy and SciPy for psychology statistics):

```powershell
cd backend
pip install -r requirements.txt
```

---

## 2. Database Diagnostic Inspection & Migration Execution

### Step 2.1: Run Read-Only Schema Inspection (Optional Diagnostic)
1. Open your **Supabase Dashboard** -> **SQL Editor** -> **New query**.
2. Open [`backend/migrations/diagnostics/inspect_existing_schema.sql`](../migrations/diagnostics/inspect_existing_schema.sql).
3. Copy and run the query. Inspect Query 8 output to review existing tables.

### Step 2.2: Execute Migration 006 (Audience Lens & Experiments)
1. In Supabase Dashboard -> **SQL Editor** -> **New query**.
2. Open [`backend/migrations/006_complete_audience_lens_experiments.sql`](../migrations/006_complete_audience_lens_experiments.sql).
3. Copy the entire file, paste into the editor, and click **Run**.
4. **Verification Query:**
   ```sql
   SELECT table_name 
   FROM information_schema.tables 
   WHERE table_schema = 'public' 
     AND table_name IN ('personas', 'audience_feedback', 'experiments', 'experiment_scenes', 'experiment_responses');
   ```
   *Expected Result:* Returns 5 rows confirming all Milestone 2 and 3 tables are present.

### Step 2.3: Verify Supabase Storage Bucket
1. In Supabase Dashboard -> **Storage**.
2. Check if a bucket named `scene-videos` exists.
3. If not, click **New bucket**:
   - Bucket Name: `scene-videos`
   - Public bucket: **Enabled** (toggle ON so video clips can be streamed by URL)
   - Click **Save**.

---

## 3. Environment Variable Configuration

Check your `.env` file at the root of `backend/`:

```env
ENV=development
AUTH_MODE=dev

# Supabase Transaction Pooler URI (port 6543)
DATABASE_URL=postgresql://postgres.your-ref:password@aws-0-us-east-1.pooler.supabase.com:6543/postgres

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_KEY=your-service-role-key
SUPABASE_STORAGE_BUCKET=scene-videos
MAX_VIDEO_SIZE_MB=100

# LLM Selection:
# Use 'mock' for instant zero-quota testing
# Use 'gemini' for live Google Gemini generation
LLM_PROVIDER=mock
GEMINI_API_KEY=AIzaSyYourGeminiApiKeyHere
GEMINI_MODEL=gemini-3.8-flash
```

---

## 4. Starting the Backend Server

From PowerShell within `backend/`:

```powershell
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Open your browser to: **[http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)**

---

## 5. Milestone 1: Shot Designer Testing

*(Works with either `LLM_PROVIDER=mock` or `LLM_PROVIDER=gemini`)*

### Test 1.1: System & Auth Check
1. Expand `GET /health` -> click **Try it out** -> **Execute**.
   - *Status:* `200 OK` (`{"status": "ok", "environment": "development"}`)
2. Expand `GET /api/v1/auth/me` -> **Execute**.
   - *Status:* `200 OK` (returns `DEV_USER` in dev mode)
3. Expand `GET /api/v1/meta/options` -> **Execute**.
   - *Status:* `200 OK` (returns emotions, budgets, and statuses)

### Test 1.2: Create a Project
1. Expand `POST /api/v1/projects` -> **Try it out**.
2. Paste Body:
   ```json
   {
     "name": "Interrogation Chamber",
     "type": "shot_design",
     "description": "Detective questions suspect across a metal table."
   }
   ```
3. Click **Execute**.
   - *Status:* `201 Created`
   - Copy the returned `"id"` (Project UUID).

### Test 1.3: Create a Scene
1. Expand `POST /api/v1/scenes` -> **Try it out**.
2. Paste Body (replace `project_id` with your copied UUID):
   ```json
   {
     "project_id": "YOUR_COPIED_PROJECT_UUID",
     "description": "Suspect is seated under a single stark pendant lamp. Detective stands by the door in shadow, observing silence.",
     "target_emotion": "tension",
     "character_focus": "character_a",
     "production_budget": "medium",
     "budget_notes": "Tripod, slider, and dual LED panels"
   }
   ```
3. Click **Execute**.
   - *Status:* `201 Created`
   - Note the returned `"id"` (Scene Integer, e.g. `1`).

### Test 1.4: Run Shot Designer Recommendations
1. Expand `POST /api/v1/scenes/{scene_id}/shot-designer` -> **Try it out**.
2. Set `scene_id` to your scene's integer ID -> **Execute**.
   - *Status:* `200 OK`
   - Verify that 4 distinct camera setups are generated with:
     - `perspective_name`
     - `visual_checklist` (3-6 technical camera items)
     - `production_complexity_level` and `budget_fit`
     - Grounded `knowledge_base_ids`
3. Expand `GET /api/v1/scenes/{scene_id}/recommendations` -> **Execute** -> confirms recommendations are persisted in the database.

---

## 6. Milestone 2: Audience Lens Testing

### Test 2.1: Upload a Scene Video Clip
1. Expand `POST /api/v1/scenes/{scene_id}/video` -> **Try it out**.
2. Set `scene_id` to your scene ID.
3. Choose a small test MP4 video file from your computer (under 100MB).
4. Click **Execute**.
   - *Status:* `200 OK`
   - Verify response returns `video_url` (Supabase public storage link) and `video_processing_status: "uploaded"`.

### Test 2.2: Check Video Status & Trigger Visual Analysis
1. Expand `GET /api/v1/scenes/{scene_id}/video-status` -> **Execute**.
   - *Status:* `200 OK` (`status: "uploaded"`)
2. Expand `POST /api/v1/scenes/{scene_id}/analyze-video` -> **Execute**.
   - *Status:* `200 OK`
   - Returns structured `VideoAnalysisResult` detailing `visual_summary`, `dominant_atmosphere`, `character_dynamics`, and `cinematography_observations`.
3. Check `GET /api/v1/scenes/{scene_id}/video-status` again -> confirms `status: "completed"`.

### Test 2.3: List Audience Personas
1. Expand `GET /api/v1/personas` -> **Execute**.
   - *Status:* `200 OK`
   - Returns the 5 seeded representative personas (`Maya Lin`, `David O'Connor`, `Priya Sharma`, etc.).

### Test 2.4: Simulate Persona Audience Response
1. Expand `POST /api/v1/scenes/{scene_id}/simulate-audience` -> **Try it out**.
2. Set `scene_id` to your scene ID and select persona IDs `1`, `2`, and `3`:
   ```json
   {
     "persona_ids": [1, 2, 3]
   }
   ```
3. Click **Execute**.
   - *Status:* `200 OK`
   - Verify each simulated persona returns ratings between 1.0 and 7.0 for:
     - `empathy_score`
     - `perceived_power_score`
     - `blame_score`
     - `emotional_intensity_score`
     - Qualitative `reasoning` and `overall_interpretation`.
4. Expand `GET /api/v1/scenes/{scene_id}/audience-feedback` -> **Execute** -> confirms feedback is saved in PostgreSQL.

---

## 7. Milestone 3: Psychology Experiments & Survey Testing

### Test 3.1: Create an A/B Experiment (Filmmaker)
1. Expand `POST /api/v1/experiments` -> **Try it out**.
2. Paste Body (using your project UUID):
   ```json
   {
     "project_id": "YOUR_COPIED_PROJECT_UUID",
     "title": "Camera Angle Perception Study",
     "description": "Evaluating empathy shift between high-angle vs eye-level framing",
     "hypothesis": "High-angle framing significantly increases empathy and decreases moral blame."
   }
   ```
3. Click **Execute**.
   - *Status:* `201 Created`
   - Note the returned `"id"` (e.g. `1`) and `"public_code"` (e.g. `"EXP-A4F92B"`).

### Test 3.2: Link Scene Variants (A and B)
1. Expand `POST /api/v1/experiments/{experiment_id}/scenes` -> **Try it out**.
2. Link Variant A:
   ```json
   {
     "scene_id": 1,
     "variant_label": "A",
     "notes": "Low-angle framing setup"
   }
   ```
3. Click **Execute** -> *Status:* `201 Created`.
4. Create a second scene (e.g. `POST /api/v1/scenes`) to act as Scene 2 (Variant B).
5. Link Variant B:
   ```json
   {
     "scene_id": 2,
     "variant_label": "B",
     "notes": "High-angle framing setup"
   }
   ```
6. Click **Execute** -> *Status:* `201 Created`.

### Test 3.3: Activate the Experiment
1. Expand `PATCH /api/v1/experiments/{experiment_id}` -> **Try it out**.
2. Body:
   ```json
   {
     "status": "active"
   }
   ```
3. Click **Execute** -> *Status:* `200 OK` (`status: "active"`).

### Test 3.4: Anonymous Participant Accesses Public Survey
*(No Authorization header required!)*
1. Expand `GET /api/v1/public/experiments/{experiment_code}` -> **Try it out**.
2. Set `experiment_code` to your public code (e.g. `"EXP-A4F92B"`).
3. Click **Execute**.
   - *Status:* `200 OK`
   - Returns experiment title, description, and the list of scene variants without leaking internal filmmaker data or AI predictions.

### Test 3.5: Submit Anonymous Participant Ratings
1. Expand `POST /api/v1/public/experiments/{experiment_code}/submit` -> **Try it out**.
2. Paste Body:
   ```json
   {
     "participant_code": "P-TEST001",
     "ratings": [
       {
         "scene_id": 1,
         "empathy_rating": 6.5,
         "perceived_power_rating": 3.0,
         "blame_rating": 2.0,
         "emotional_intensity_rating": 6.0,
         "notes": "Felt strong compassion for the character in this angle."
       },
       {
         "scene_id": 2,
         "empathy_rating": 3.5,
         "perceived_power_rating": 6.5,
         "blame_rating": 5.0,
         "emotional_intensity_rating": 4.0,
         "notes": "The character felt threatening and in control."
       }
     ]
   }
   ```
3. Click **Execute**.
   - *Status:* `200 OK` (`"records_saved": 2`)
4. Try executing the same request again with `"participant_code": "P-TEST001"`.
   - *Status:* `409 Conflict` (`"code": "duplicate_submission"`). Duplicate prevention verified!

### Test 3.6: Retrieve Comparative Experiment Results (Filmmaker)
1. Expand `GET /api/v1/experiments/{experiment_id}/results` -> **Execute**.
   - *Status:* `200 OK`
   - Inspect response:
     - `total_human_participants`
     - Per-variant `human_stats` (Mean, StdDev, Median, IQR)
     - `ai_predicted_mean`
     - `delta` ($\text{AI Mean} - \text{Human Mean}$) and `mean_absolute_error`
     - `variant_comparisons` showing A/B difference, hypothesis test name, and statistical significance flag.

---

## 8. Common Errors & Troubleshooting

| Error Symptom | Root Cause | Resolution |
| :--- | :--- | :--- |
| `invalid_video: Video file size exceeds limit` | File is larger than `MAX_VIDEO_SIZE_MB` | Upload a shorter clip or increase `MAX_VIDEO_SIZE_MB` in `.env`. |
| `video_unprocessed: Video analysis is currently in progress / not found` | Attempted audience simulation before video analysis was complete | Run `POST /api/v1/scenes/{id}/analyze-video` and verify status is `completed`. |
| `duplicate_submission: Participant code already submitted` | Re-submitting under identical code | Use a unique participant code or omit `participant_code` to auto-generate one. |
| `experiment_inactive: Experiment is currently draft/closed` | Experiment status is not `active` | Use `PATCH /api/v1/experiments/{id}` with `{"status": "active"}`. |
| `ai_service_error: Timeout or demand spikes` | Google Gemini API transient latency | Switch to `LLM_PROVIDER=mock` in `.env` for zero-quota local testing. |

---

## 9. Final End-to-End Checklist

- [ ] Project and Scene creation verified (`POST /api/v1/projects`, `POST /api/v1/scenes`)
- [ ] Shot Designer generates 4–5 grounded recommendations (`POST /api/v1/scenes/{id}/shot-designer`)
- [ ] Video upload succeeds and stores in Supabase Storage (`POST /api/v1/scenes/{id}/video`)
- [ ] Multimodal video analysis produces visual breakdown (`POST /api/v1/scenes/{id}/analyze-video`)
- [ ] Audience simulation produces Likert ratings across personas (`POST /api/v1/scenes/{id}/simulate-audience`)
- [ ] Experiment links A/B scene variants (`POST /api/v1/experiments/{id}/scenes`)
- [ ] Public survey accepts unauthenticated ratings (`POST /api/v1/public/experiments/{code}/submit`)
- [ ] Statistical results compare AI predictions vs. Human ratings (`GET /api/v1/experiments/{id}/results`)

