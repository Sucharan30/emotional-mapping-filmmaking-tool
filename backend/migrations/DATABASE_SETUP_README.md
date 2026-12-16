# Database Setup Guide — Emotional Mapping

> [!IMPORTANT]
> **Canonical Setup Update:** All setup scripts have been consolidated into a single authoritative file:  
> [backend/supabase/EMOTIONAL_MAPPING_SETUP.sql](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/backend/supabase/EMOTIONAL_MAPPING_SETUP.sql)  
> See also the root [SETUP.md](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/SETUP.md) for complete step-by-step laptop instructions. Older files inside `backend/sql/` and `backend/migrations/` are now **deprecated**.

---

## 1. Important Note on Supabase Projects

> [!IMPORTANT]
> **Is this the same database Sara will use or a separate project?**  
> - **If Sara is creating her own separate Supabase project:** She must create a new project on [supabase.com](https://supabase.com), run the single SQL setup script below in that project's SQL Editor, and update her own `.env` file with her project's URL, Database Pooler URI, and API keys.
> - **If Sara is collaborating on the existing project (`qrahzoyfcjaiakyizofq`):** Running the script on the existing database is 100% safe and idempotent. It will update the schema non-destructively without modifying or deleting existing records.

---

## 2. One-Step SQL Database Setup

The single authoritative setup script is:  
📂 [backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql)

### Step 1: Run the Script in Supabase
1. Open the [Supabase Dashboard](https://supabase.com/dashboard).
2. Select your project and navigate to **SQL Editor** (left sidebar).
3. Click **New query**.
4. Open [EMOTIONAL_MAPPING_COMPLETE_SETUP.sql](file:///d:/CreatED/Emotional%20Mapping%20Film%20Making%20tool/backend/migrations/EMOTIONAL_MAPPING_COMPLETE_SETUP.sql), copy the entire file contents, and paste it into the editor.
5. Click **Run** (or press `Ctrl+Enter` / `Cmd+Enter`).
6. Confirm that the status message displays: `Success. No rows returned`.

---

## 3. Storage Bucket Configuration (Manual Step)

PostgreSQL SQL cannot configure Supabase Storage object buckets directly. Configure the video storage bucket in the Supabase Dashboard:

1. In the Supabase Dashboard, click **Storage** in the left sidebar.
2. Click **New bucket**.
3. Set **Bucket Name** to: `scene-videos`
4. Keep **Public bucket** toggled `OFF` (**Private**).
   > *Why Private with server-side signed URLs?* Scene videos uploaded to `scenes/{id}_{random_uuid}.mp4` remain protected in private storage. The FastAPI backend dynamically generates short-lived signed URLs for `<video>` playback in Audience Lens and active Public Surveys (and downloads actual video bytes server-side via the service key for Gemini analysis).
5. Set **File size limit** to: `100 MB` (or your preferred ceiling).
6. Click **Save bucket**.

---

## 4. How to Verify the Database Setup

Run the following quick query in the Supabase **SQL Editor** to verify that all 10 core tables are active with Row Level Security enabled:

```sql
SELECT 
    schemaname,
    tablename,
    rowsecurity AS rls_enabled
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY tablename;
```

### Expected Output:
| tablename | rls_enabled | Module |
| :--- | :---: | :--- |
| `ai_usage` | `true` | System / AI Quota |
| `audience_feedback` | `true` | Module 2: Audience Lens |
| `experiment_responses` | `true` | Module 3: Psychology Experiments |
| `experiment_scenes` | `true` | Module 3: Psychology Experiments |
| `experiments` | `true` | Module 3: Psychology Experiments |
| `knowledge_base` | `true` | Module 1: Shot Designer |
| `personas` | `true` | Module 2: Audience Lens |
| `projects` | `true` | Module 1: Shot Designer |
| `scenes` | `true` | Module 1 & 2 Core |
| `shot_recommendations` | `true` | Module 1: Shot Designer |

To verify that the seed personas and knowledge base techniques were populated:
```sql
SELECT count(*) AS persona_count FROM personas;
-- Expected: >= 5

SELECT count(*) AS kb_technique_count FROM knowledge_base;
-- Expected: >= 7
```

---

## 5. Security & Access Rules Summary

| Table | Filmmaker Role (`authenticated`) | Public Participants (`anon`) |
| :--- | :--- | :--- |
| `projects` | Full CRUD for records where `user_id = auth.uid()` | Denied (No access) |
| `scenes` | Full CRUD for scenes in filmmaker projects | Read-only for scenes in active experiments |
| `shot_recommendations` | Full CRUD for scenes in filmmaker projects | Denied (No access) |
| `knowledge_base` | Read-only reference catalog | Read-only reference catalog |
| `personas` | Read-only audience personas | Read-only audience personas |
| `audience_feedback` | Full CRUD for scenes in filmmaker projects | Denied (No access) |
| `experiments` | Full CRUD for experiments where `user_id = auth.uid()` | Read-only when `status = 'active'` |
| `experiment_scenes` | Full CRUD for variants in filmmaker experiments | Read-only for variants in active experiments |
| `experiment_responses` | Read and delete responses for scenes in filmmaker projects | **INSERT only** for active experiments (Cannot view others' ratings) |

> [!NOTE]
> During local auth-free development (`AUTH_MODE=disabled`), `projects.user_id`, `experiments.user_id`, and `ai_usage.user_id` accept `NULL` in PostgreSQL so FastAPI can persist studio data without dummy UUIDs while keeping RLS policies strict (`user_id = auth.uid()`) for future Supabase Auth re-enablement.
