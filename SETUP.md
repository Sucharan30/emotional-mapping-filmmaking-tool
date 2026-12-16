# Emotional Mapping — Complete Laptop & Student Setup Guide

Reproducible step-by-step guide to run **Emotional Mapping – AI-Powered Filmmaking & Audience Response Analysis** using **Supabase PostgreSQL**, **Private Supabase Storage**, **Google Gemini**, **FastAPI**, and **React + Vite**.

> **Note:** Authentication is temporarily disabled (`AUTH_MODE=disabled`) so all studio modules open directly without login screens. Never place Supabase `service_role` keys or Gemini keys in frontend files.

---

## 1. Install Python and Node.js

- **Python:** Install **Python 3.11+** (`python --version`)
- **Node.js:** Install **Node.js 18+** / npm (`node --version`, `npm --version`)

---

## 2. Clone or Download the Project

Open a terminal inside the repository root folder:

```powershell
cd "path\to\Emotional Mapping Film Making tool"
```

---

## 3. Create a Supabase Project

1. Sign in at [supabase.com](https://supabase.com) and click **New Project**.
2. Save your **Database Password**.
3. Collect these credentials from **Project Settings -> API** and **Project Settings -> Database**:
   - **Transaction Pooler URI** (port `6543`, Transaction mode) -> `DATABASE_URL`
   - **Project URL** -> `SUPABASE_URL`
   - **anon public key** -> `SUPABASE_ANON_KEY`
   - **service_role secret key** -> `SUPABASE_SERVICE_KEY` (backend only)

---

## 4. Open Supabase SQL Editor

In your Supabase project dashboard left sidebar, open **SQL Editor -> New query**.

---

## 5. Run the Single Canonical Setup File

Open [`backend/supabase/EMOTIONAL_MAPPING_SETUP.sql`](backend/supabase/EMOTIONAL_MAPPING_SETUP.sql), copy the **entire** contents, paste into the Supabase SQL Editor, and click **Run**.

This single idempotent script creates:
- All 10 PostgreSQL tables (`projects`, `scenes`, `knowledge_base`, `shot_recommendations`, `ai_usage`, `personas`, `audience_feedback`, `experiments`, `experiment_scenes`, `experiment_responses`)
- Indexes, foreign keys, check constraints, and `updated_at` triggers
- 20 seeded cinematography techniques (`knowledge_base`) and 5 initial diverse personas (`personas`)
- RLS policies compatible with auth-disabled FastAPI studio use + anonymous active surveys
- The private **`scene-videos`** Supabase Storage bucket (`public = false`, 100 MB limit)

> **Storage verification check:** Go to **Storage -> Buckets** and confirm `scene-videos` exists and is marked **Private** (`Public = OFF`). If restricted SQL privileges prevented auto-creation, manually click **New bucket**, name it `scene-videos`, leave **Public** OFF, and set a `100 MB` limit.

---

## 6. Configure Backend Environment Variables

Copy the backend example file to `backend/.env` (or `.env` at the repo root):

```powershell
Copy-Item backend\.env.example backend\.env
```

Edit `backend/.env` with your own credentials:

```env
ENV=development
AUTH_MODE=disabled
DATABASE_URL=postgresql://postgres.[YOUR-PROJECT-REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres
SUPABASE_URL=https://[YOUR-PROJECT-REF].supabase.co
SUPABASE_ANON_KEY=[YOUR-ANON-KEY]
SUPABASE_SERVICE_KEY=[YOUR-SERVICE-ROLE-KEY]
SUPABASE_STORAGE_BUCKET=scene-videos
MAX_VIDEO_SIZE_MB=100
LLM_PROVIDER=gemini
GEMINI_API_KEY=[YOUR-GEMINI-API-KEY]
GEMINI_MODEL=gemini-3.5-flash
ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
```

---

## 7. Configure Frontend Environment Variables

```powershell
Copy-Item frontend\.env.example frontend\.env
```

Confirm `frontend/.env` contains:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

---

## 8. Install Dependencies

### Backend (Virtual Environment)

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
```

### Frontend

```powershell
cd frontend
npm install
cd ..
```

---

## 9. Start the Backend

From the repository root (with `(venv)` active):

```powershell
cd backend
uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```

Interactive OpenAPI docs: `http://127.0.0.1:8000/docs`

---

## 10. Start the Frontend

In a second terminal:

```powershell
cd frontend
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173/` or `http://127.0.0.1:5173/`) in your browser. Notice the navbar shows `LOCAL MODE` with no login barrier.

---

## 11. Verify Using the Health Endpoint

Check in browser or terminal:

```powershell
curl http://127.0.0.1:8000/health
```

Expected response: `{"status":"ok","environment":"development","version":"1.0.0"}`.
Also check `http://127.0.0.1:8000/api/v1/personas` and `http://127.0.0.1:8000/api/v1/knowledge-base` to verify seeded Supabase records load cleanly.

---

## 12. Test Each Module End-to-End

1. **Module 1 — Shot Designer:** Create a project -> select an emotion (`Empathy`, `Power`, etc.) -> describe a scene (at least 10 chars), choose character alignment & budget -> click **Generate Perspectives** -> compare setups -> inspect Visual Guide & **Save to Project** -> verify persisted setups reload when re-opening the scene.
2. **Module 2 — Audience Lens:** Open a scene -> upload an `.mp4` or `.mov` video clip (stored privately in `scene-videos`) -> confirm playback works via signed URL -> filter personas or save a **Custom Persona** -> click **Analyze Video & Simulate** (runs Gemini multimodal analysis on actual downloaded video bytes + persona ratings) -> inspect **Scene Insights**.
3. **Module 3 — Psychology Experiments:** Open **Experiments** -> create a study -> link at least 2 scene variants (`Variant A`, `Variant B`) -> set study status to **Active** -> copy and open the public survey URL (`#/public/experiments/EXP-...`) in an incognito window -> submit anonymous ratings -> return to the studio dashboard to inspect descriptive statistics, Welch's t-test comparisons, and AI vs. Human divergence.
