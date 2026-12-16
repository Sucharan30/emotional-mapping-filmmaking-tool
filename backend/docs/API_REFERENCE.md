# Emotional Mapping API Reference

**Base URL:** `http://localhost:8000/api/v1`  
**Interactive Docs:** `http://localhost:8000/docs` (Swagger UI) | `http://localhost:8000/redoc` (ReDoc)  
**Authentication:** HTTP Bearer JWT via Supabase Auth (`Authorization: Bearer <access_token>`).  
In development mode (`AUTH_MODE=dev`), the header can be omitted to use the default `DEV_USER`.  
Public participant endpoints (`/api/v1/public/*`) do **not** require authentication.

---

## Uniform Error Response Envelope

All error responses return a standardized JSON structure with consistent HTTP status codes:

```json
{
  "error": {
    "code": "resource_not_found",
    "message": "Human-readable description of error.",
    "details": null
  }
}
```

| HTTP Status | Error Code | Description |
| :---: | :--- | :--- |
| `400` | `invalid_request` / `invalid_video` | Bad request parameters or file constraints violated |
| `401` | `missing_token` / `invalid_token` | Missing or invalid Supabase Bearer JWT |
| `403` | `experiment_inactive` | Attempting to access an inactive or closed experiment |
| `404` | `not_found` / `scene_not_found` | Resource does not exist or access denied (anti-enumeration) |
| `409` | `duplicate_submission` | Participant has already submitted responses for experiment |
| `422` | `validation_error` | Pydantic request schema validation failed |
| `429` | `daily_limit_exceeded` | Daily AI quota (20 generations/day) reached |
| `502` | `ai_validation_error` | Upstream LLM output failed schema validation after retries |
| `503` | `ai_service_error` | Upstream AI service unavailable or timed out |

---

## 1. System & Metadata Endpoints

### `GET /health` or `GET /api/v1/health`
Liveness probe for monitoring uptime and platform deployment.
- **Auth:** None (Public)
- **Response `200 OK`:**
  ```json
  {
    "status": "ok",
    "environment": "development",
    "version": "1.0.0"
  }
  ```

### `GET /api/v1/auth/me`
Returns authenticated user session details verified against Supabase.
- **Auth:** Bearer JWT required (or `DEV_USER` in dev mode)
- **Response `200 OK`:**
  ```json
  {
    "id": "11111111-1111-1111-1111-111111111111",
    "email": "filmmaker@created.local"
  }
  ```

### `GET /api/v1/meta/options`
Returns application-wide controlled vocabularies and dropdown choices.
- **Auth:** None (Public)
- **Response `200 OK`:**
  ```json
  {
    "emotions": ["empathy", "power", "vulnerability", "tension", "isolation", "intimacy", "detachment", "blame"],
    "budget_levels": ["low", "medium", "high"],
    "character_focus_options": ["character_a", "character_b", "neutral_observer"],
    "complexity_levels": ["Low", "Medium", "High"],
    "budget_fit_levels": ["good_fit", "stretch", "beyond_budget"],
    "project_types": ["shot_design", "audience_test"],
    "kb_categories": ["angle", "shot_type", "framing", "movement", "distance"],
    "kb_review_status": ["draft", "reviewed"],
    "film_familiarity_options": ["Casual", "Regular", "Enthusiast"],
    "video_processing_statuses": ["none", "uploaded", "processing", "completed", "failed"],
    "experiment_statuses": ["draft", "active", "closed"]
  }
  ```

---

## 2. Projects Endpoints (Module 1)

### `POST /api/v1/projects`
Creates a new film project.
- **Auth:** Bearer JWT
- **Request Body:**
  ```json
  {
    "name": "Interrogation Room Drama",
    "type": "shot_design",
    "description": "A psychological drama taking place across an interrogation table."
  }
  ```
- **Response `201 Created`:** Returns `ProjectResponse`.

### `GET /api/v1/projects`
Lists all film projects owned by the user.
- **Query Params:** `limit` (default 50), `offset` (default 0)
- **Response `200 OK`:** `PaginatedProjectsResponse`

### `GET /api/v1/projects/{project_id}`
Retrieves single project including all embedded scenes.
- **Response `200 OK`:** `ProjectResponse`

### `PATCH /api/v1/projects/{project_id}`
Updates project title or description.
- **Response `200 OK`:** `ProjectResponse`

### `DELETE /api/v1/projects/{project_id}`
Deletes project and cascades delete to scenes and shot recommendations.
- **Response `204 No Content`**

---

## 3. Scenes & Shot Designer Endpoints (Module 1)

### `POST /api/v1/scenes`
Creates a narrative scene under an authorized project.
- **Request Body:**
  ```json
  {
    "project_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "description": "Detective questions suspect under harsh spotlight.",
    "target_emotion": "tension",
    "character_focus": "character_a",
    "production_budget": "medium",
    "budget_notes": "Tripod and 2 light package available"
  }
  ```
- **Response `201 Created`:** `SceneResponse`

### `GET /api/v1/scenes`
Lists scenes with optional project filtering.
- **Query Params:** `project_id` (optional UUID), `limit` (int), `offset` (int)
- **Response `200 OK`:** `PaginatedScenesResponse`

### `GET /api/v1/scenes/{scene_id}`
Retrieves scene by integer ID with recommendations.
- **Response `200 OK`:** `SceneResponse`

### `PATCH /api/v1/scenes/{scene_id}`
Updates scene narrative or budget constraints.
- **Response `200 OK`:** `SceneResponse`

### `DELETE /api/v1/scenes/{scene_id}`
Deletes scene.
- **Response `204 No Content`**

### `POST /api/v1/scenes/{scene_id}/shot-designer` or `POST /api/v1/scenes/design-shots`
Invokes the AI Shot Designer engine to generate 4–5 grounded camera setups.
- **Response `200 OK`:**
  ```json
  {
    "scene_id": 1,
    "recommendations": [
      {
        "id": 101,
        "scene_id": 1,
        "rank": 1,
        "perspective_name": "The Claustrophobic Observer (High-Angle Medium Close-Up)",
        "reasoning": "Creates mounting psychological vulnerability...",
        "visual_checklist": [
          "50mm prime lens at T2.0",
          "Camera 25 degrees above subject eyeline tilted downward",
          "Single overhead practical bare bulb key with 40-degree grid"
        ],
        "context_caveat": "Ensure fill light is completely flagged off.",
        "production_complexity_level": "Low",
        "production_complexity_reason": "Standard prime lens with minimal grip gear.",
        "budget_fit": "good_fit",
        "budget_fit_reason": "Operable within low/medium budget.",
        "knowledge_base_ids": ["3"],
        "model_name": "gemini-3.8-flash"
      }
    ],
    "model_used": "gemini-3.8-flash"
  }
  ```

### `GET /api/v1/scenes/{scene_id}/recommendations`
Retrieves previously generated shot recommendations for a scene.
- **Response `200 OK`:** `List[ShotRecommendationResponse]`

---

## 4. Cinematography Knowledge Base (Module 1)

### `GET /api/v1/knowledge-base`
Filterable cinematography techniques library.
- **Query Params:** `category`, `emotion`, `review_status`, `limit`, `offset`
- **Response `200 OK`:** `KnowledgeBaseListResponse`

### `GET /api/v1/knowledge-base/{kb_id}`
Retrieves technique details by integer ID.
- **Response `200 OK`:** `KnowledgeBaseResponse`

---

## 5. Audience Lens & Video Analysis (Module 2)

### `POST /api/v1/scenes/{scene_id}/video`
Uploads an actual video file (MP4 / MOV, up to 100MB) to Supabase Storage.
- **Content-Type:** `multipart/form-data`
- **Form Field:** `file` (Binary video file)
- **Response `200 OK`:**
  ```json
  {
    "scene_id": 1,
    "video_url": "https://xyz.supabase.co/storage/v1/object/public/scene-videos/scenes/1_a9f4c82b.mp4",
    "storage_path": "scenes/1_a9f4c82b.mp4",
    "video_processing_status": "uploaded",
    "message": "Video uploaded successfully. Ready for visual analysis."
  }
  ```

### `GET /api/v1/scenes/{scene_id}/video-status`
Returns video processing lifecycle state and visual analysis.
- **Response `200 OK`:**
  ```json
  {
    "scene_id": 1,
    "video_url": "https://xyz.supabase.co/.../scenes/1_a9f4c82b.mp4",
    "status": "completed",
    "error_message": null,
    "video_analysis": {
      "visual_summary": "A tense two-character confrontation...",
      "dominant_atmosphere": "Moody low-key lighting with deep shadows.",
      "character_dynamics": [
        "Character A steps back into shadow",
        "Character B advances aggressively"
      ],
      "cinematography_observations": [
        "Low-angle medium close-up",
        "Subtle handheld camera micro-shake"
      ],
      "emotional_valence": "High interpersonal tension and vulnerability",
      "limitations": "Audio cues absent; micro-expressions partially obscured."
    }
  }
  ```

### `POST /api/v1/scenes/{scene_id}/analyze-video`
Triggers multimodal Gemini visual analysis of the uploaded video.
- **Response `200 OK`:** Returns `VideoAnalysisResult`.

### `GET /api/v1/personas`
Retrieves audience viewing personas for simulation.
- **Response `200 OK`:**
  ```json
  {
    "items": [
      {
        "id": 1,
        "name": "Maya Lin",
        "age_range": "22-28",
        "region": "North America (Urban)",
        "language": "English",
        "cultural_context": "Contemporary independent cinema viewer...",
        "film_familiarity": "Enthusiast",
        "description": "Attuned to visual composition..."
      }
    ],
    "total": 5
  }
  ```

### `POST /api/v1/scenes/{scene_id}/simulate-audience`
Simulates audience cognitive and emotional appraisal across chosen personas.
- **Request Body:**
  ```json
  {
    "persona_ids": [1, 2, 3]
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "scene_id": 1,
    "results": [
      {
        "id": 401,
        "scene_id": 1,
        "persona_id": 1,
        "empathy_score": 5.8,
        "perceived_power_score": 3.2,
        "blame_score": 2.0,
        "emotional_intensity_score": 6.2,
        "overall_interpretation": "Reads the low-angle framing as an intimate struggle for agency...",
        "reasoning": "Grounded in the observed handheld camera motion...",
        "model_name": "gemini-3.8-flash"
      }
    ],
    "overall_summary": "High empathy variance across personas driven by camera proximity.",
    "model_used": "gemini-3.8-flash"
  }
  ```

### `GET /api/v1/scenes/{scene_id}/audience-feedback`
Retrieves saved audience persona predictions for a scene.
- **Response `200 OK`:** `SceneAudienceFeedbackListResponse`

---

## 6. Psychology Experiments & Empirical Analysis (Module 3)

### `POST /api/v1/experiments`
Creates a new psychology experiment under a project.
- **Request Body:**
  ```json
  {
    "project_id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
    "title": "Camera Angle Empathy Study",
    "description": "A/B comparison of high-angle vs eye-level framing",
    "hypothesis": "High-angle camera positioning significantly increases viewer empathy."
  }
  ```
- **Response `201 Created`:** `ExperimentResponseOut` (includes generated `public_code`, e.g. `EXP-9B2F10`).

### `GET /api/v1/experiments`
Lists all experiments for the authenticated filmmaker.
- **Response `200 OK`:** `ExperimentListResponse`

### `GET /api/v1/experiments/{experiment_id}`
Retrieves single experiment with linked scene variants.
- **Response `200 OK`:** `ExperimentResponseOut`

### `PATCH /api/v1/experiments/{experiment_id}`
Updates experiment details or changes status (`draft` → `active` → `closed`).
- **Response `200 OK`:** `ExperimentResponseOut`

### `POST /api/v1/experiments/{experiment_id}/scenes`
Links a scene variant to an experiment (e.g. Variant A or Variant B).
- **Request Body:**
  ```json
  {
    "scene_id": 1,
    "variant_label": "A",
    "notes": "Original high-angle setup"
  }
  ```
- **Response `201 Created`:** `ExperimentSceneResponse`

### `DELETE /api/v1/experiments/{experiment_id}/scenes/{scene_id}`
Removes a scene variant from an experiment.
- **Response `204 No Content`**

### `GET /api/v1/experiments/{experiment_id}/results`
Computes comparative statistical metrics (Human Empirical Data vs. AI Persona Predictions and A/B Variant Comparison).
- **Response `200 OK`:**
  ```json
  {
    "experiment_id": 1,
    "title": "Camera Angle Empathy Study",
    "status": "active",
    "public_code": "EXP-9B2F10",
    "total_human_participants": 12,
    "variants": [
      {
        "scene_id": 1,
        "variant_label": "A",
        "scene_description": "Interrogation Scene Variant A",
        "video_url": "https://xyz.supabase.co/.../clip_a.mp4",
        "human_response_count": 12,
        "ai_prediction_count": 3,
        "metrics": {
          "empathy": {
            "metric_name": "empathy",
            "ai_predicted_mean": 5.8,
            "human_stats": {
              "mean": 5.2,
              "std_dev": 0.85,
              "median": 5.0,
              "iqr": 1.0,
              "min_score": 3.5,
              "max_score": 6.5,
              "count": 12
            },
            "delta": 0.6,
            "mean_absolute_error": 0.6
          }
        }
      }
    ],
    "variant_comparisons": [
      {
        "metric_name": "empathy",
        "variant_a_mean": 5.2,
        "variant_b_mean": 3.8,
        "mean_difference": -1.4,
        "test_name": "Welch's Two-Sample Independent t-test",
        "test_statistic": -3.42,
        "p_value": 0.0031,
        "statistically_significant": true,
        "interpretation": "Statistically significant difference detected (p=0.0031 < 0.05)."
      }
    ],
    "overall_interpretation": "Experiment 'Camera Angle Empathy Study' incorporates 12 unique human responses...",
    "methodological_limitations": [
      "Participant evaluations are self-reported on a discrete 1-7 Likert scale."
    ]
  }
  ```

---

## 7. Anonymous Public Participant Survey (Module 3)

### `GET /api/v1/public/experiments/{experiment_code}`
Public endpoint for survey participants to view scene clips.
- **Auth:** None (Public)
- **Response `200 OK`:** `PublicSurveyInfoResponse`

### `POST /api/v1/public/experiments/{experiment_code}/submit`
Public endpoint for survey participants to submit Likert ratings (1.0 to 7.0).
- **Auth:** None (Public)
- **Request Body:**
  ```json
  {
    "participant_code": "P-VOLUNTEER99",
    "ratings": [
      {
        "scene_id": 1,
        "empathy_rating": 6.0,
        "perceived_power_rating": 3.0,
        "blame_rating": 2.0,
        "emotional_intensity_rating": 5.5,
        "notes": "Felt deep sympathy for the seated suspect."
      }
    ]
  }
  ```
- **Response `200 OK`:**
  ```json
  {
    "participant_code": "P-VOLUNTEER99",
    "records_saved": 1,
    "message": "Thank you! Your responses have been successfully recorded."
  }
  ```

