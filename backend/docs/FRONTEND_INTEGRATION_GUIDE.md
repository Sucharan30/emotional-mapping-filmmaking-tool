# Frontend Integration Guide — Emotional Mapping

This guide explains how to connect a **React + Vite** frontend to the completed **FastAPI** backend for all three modules: Shot Designer, Audience Lens, and Psychology Experiments.

---

## 1. Environment & API Configuration

In your frontend root (`frontend/.env`):

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.your-anon-key
```

### Axios / Fetch Client Setup:

```javascript
// src/api/client.js
import axios from 'axios';
import { supabase } from '../lib/supabaseClient';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically inject Supabase JWT Bearer token into outgoing requests
apiClient.interceptors.request.use(async (config) => {
  // Public survey routes do not require authorization
  if (config.url?.startsWith('/public/')) {
    return config;
  }

  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Standardized error interceptor
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const errorData = error.response?.data?.error;
    const customError = new Error(errorData?.message || 'Network error occurred');
    customError.code = errorData?.code || 'unknown_error';
    customError.details = errorData?.details || null;
    customError.status = error.response?.status;
    return Promise.reject(customError);
  }
);
```

---

## 2. Authentication Flow (Supabase Email OTP)

The frontend handles the passwordless OTP login directly with `supabase-js`, then verifies session status with the backend:

```javascript
import { supabase } from './lib/supabaseClient';
import { apiClient } from './api/client';

// 1. Request OTP email
export async function sendSignInLink(email) {
  const { error } = await supabase.auth.signInWithOtp({ email });
  if (error) throw error;
}

// 2. Verify 6-digit OTP code entered by user
export async function verifyOtpCode(email, token) {
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: 'email',
  });
  if (error) throw error;
  return data.session;
}

// 3. Confirm backend authentication state
export async function checkBackendAuth() {
  const res = await apiClient.get('/auth/me');
  return res.data; // { id: "uuid", email: "filmmaker@example.com" }
}
```

> [!NOTE]
> In local development mode (`AUTH_MODE=dev`), the backend automatically bypasses JWT verification and returns `DEV_USER` (`filmmaker@created.local`) if the Authorization header is omitted.

---

## 3. Module 1: Projects & Shot Designer

### A. Create Project & Scene
```javascript
// 1. Create a project
const projectRes = await apiClient.post('/projects', {
  name: 'Nocturnal Stalker',
  type: 'shot_design',
  description: 'A suspenseful thriller set in an abandoned warehouse.'
});
const projectId = projectRes.data.id;

// 2. Create a scene under this project
const sceneRes = await apiClient.post('/scenes', {
  project_id: projectId,
  description: 'Protagonist hides behind shipping containers while a guard searches with a flashlight.',
  target_emotion: 'tension',
  character_focus: 'character_a',
  production_budget: 'medium',
  budget_notes: 'Slider and portable LED panel available'
});
const sceneId = sceneRes.data.id;
```

### B. Generate Shot Recommendations
```javascript
// Generates 4-5 grounded camera setups
const recsRes = await apiClient.post(`/scenes/${sceneId}/shot-designer`);
const recommendations = recsRes.data.recommendations;
// Render perspective cards: perspective_name, reasoning, visual_checklist, complexity, budget_fit
```

### C. Retrieve Stored Recommendations
```javascript
const savedRecs = await apiClient.get(`/scenes/${sceneId}/recommendations`);
```

---

## 4. Module 2: Audience Lens

### A. Video Upload (Multipart Form Data)
```javascript
export async function uploadSceneVideo(sceneId, file, onProgress) {
  const formData = new FormData();
  formData.append('file', file);

  const res = await apiClient.post(`/scenes/${sceneId}/video`, formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    onUploadProgress: (progressEvent) => {
      const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
      if (onProgress) onProgress(percent);
    },
  });
  return res.data; // { video_url, video_processing_status: "uploaded" }
}
```

### B. Trigger Multimodal Video Analysis
```javascript
// 1. Trigger Gemini visual analysis
await apiClient.post(`/scenes/${sceneId}/analyze-video`);

// 2. Poll video status until completed or failed
export async function pollVideoStatus(sceneId) {
  const res = await apiClient.get(`/scenes/${sceneId}/video-status`);
  return res.data; // { status: "processing" | "completed" | "failed", video_analysis }
}
```

### C. Audience Persona Simulation
```javascript
// 1. Fetch available personas
const personasRes = await apiClient.get('/personas');
const personas = personasRes.data.items;

// 2. Simulate reactions across selected personas
const simulationRes = await apiClient.post(`/scenes/${sceneId}/simulate-audience`, {
  persona_ids: [1, 2, 3]
});
const simulationResults = simulationRes.data.results;

// Each item in simulationResults contains:
// - persona.name
// - empathy_score (1.0 - 7.0)
// - perceived_power_score (1.0 - 7.0)
// - blame_score (1.0 - 7.0)
// - emotional_intensity_score (1.0 - 7.0)
// - overall_interpretation
// - reasoning
```

---

## 5. Module 3: Psychology Experiments & Surveys

### A. Create A/B Experiment (Filmmaker)
```javascript
// 1. Create experiment
const expRes = await apiClient.post('/experiments', {
  project_id: projectId,
  title: 'Camera Angle Empathy Study',
  description: 'Testing high angle vs eye-level framing',
  hypothesis: 'High-angle shot significantly increases viewer empathy toward character A.'
});
const experimentId = expRes.data.id;
const publicCode = expRes.data.public_code; // e.g. "EXP-7FA201"

// 2. Link Variant A and Variant B scenes
await apiClient.post(`/experiments/${experimentId}/scenes`, {
  scene_id: sceneIdA,
  variant_label: 'A',
  notes: 'High-angle close-up'
});

await apiClient.post(`/experiments/${experimentId}/scenes`, {
  scene_id: sceneIdB,
  variant_label: 'B',
  notes: 'Eye-level wide shot'
});

// 3. Activate experiment so participants can access it
await apiClient.patch(`/experiments/${experimentId}`, {
  status: 'active'
});
```

### B. Public Survey (Anonymous Human Participant)
A public page at `/survey/:code` can call:

```javascript
// 1. Fetch experiment survey info (NO LOGIN REQUIRED)
const surveyRes = await apiClient.get(`/public/experiments/${publicCode}`);
const variants = surveyRes.data.variants; // Array of { scene_id, variant_label, description, video_url }

// 2. Submit participant Likert ratings (NO LOGIN REQUIRED)
await apiClient.post(`/public/experiments/${publicCode}/submit`, {
  participant_code: null, // Auto-generated by backend if null
  ratings: [
    {
      scene_id: variants[0].scene_id,
      empathy_rating: 6.0,
      perceived_power_rating: 3.5,
      blame_rating: 2.0,
      emotional_intensity_rating: 5.5,
      notes: 'I felt strong compassion for the character in this angle.'
    },
    {
      scene_id: variants[1].scene_id,
      empathy_rating: 4.0,
      perceived_power_rating: 6.0,
      blame_rating: 4.5,
      emotional_intensity_rating: 3.5,
      notes: 'The character seemed distant and in control here.'
    }
  ]
});
```

### C. Retrieve Comparative Experiment Results (Filmmaker)
```javascript
const resultsRes = await apiClient.get(`/experiments/${experimentId}/results`);
const results = resultsRes.data;

// results provides:
// - total_human_participants
// - variants[].metrics.empathy.ai_predicted_mean
// - variants[].metrics.empathy.human_stats.mean
// - variants[].metrics.empathy.delta (AI Mean - Human Mean)
// - variants[].metrics.empathy.mean_absolute_error (MAE)
// - variant_comparisons[] (A/B mean difference, t-statistic, p-value, significance)
```

---

## 6. Recommended UI Visualizations

1. **Shot Designer Cards:**
   - Display recommended perspective names with pill badges for `production_complexity_level` (Green=Low, Yellow=Medium, Red=High).
   - Render `visual_checklist` as an interactive checklist for the DP.
2. **Audience Lens Radar / Bar Chart:**
   - Group by persona to display side-by-side Likert ratings for Empathy, Power, Blame, and Intensity (scale 1 to 7).
3. **AI vs. Human Comparison Chart:**
   - Dual-bar chart comparing `ai_predicted_mean` vs `human_stats.mean` per variant with $\Delta$ error indicator.
4. **A/B Variant Significance Banner:**
   - When `variant_comparisons[].statistically_significant` is `true`, render an alert banner displaying the p-value ($p < 0.05$).

