"""
constants.py — Controlled vocabularies for the Emotional Mapping application.

All valid enum values live here. Change values in this one file;
the database CHECK constraints, Pydantic validators, and the
GET /api/v1/meta/options endpoint all read from here.
"""

from typing import List

# ── Emotions ──────────────────────────────────────────────────────────────────
# Used in:
#   - scenes.target_emotion
#   - knowledge_base.potential_emotions[] values
#   - GET /api/v1/meta/options
EMOTIONS: List[str] = [
    "empathy",
    "power",
    "vulnerability",
    "tension",
    "isolation",
    "intimacy",
    "detachment",
    "blame",
]

# ── Production budget levels ──────────────────────────────────────────────────
BUDGET_LEVELS: List[str] = ["low", "medium", "high"]

# ── Character focus options ───────────────────────────────────────────────────
CHARACTER_FOCUS_OPTIONS: List[str] = [
    "character_a",
    "character_b",
    "neutral_observer",
]

# ── Production complexity ─────────────────────────────────────────────────────
COMPLEXITY_LEVELS: List[str] = ["Low", "Medium", "High"]

# ── Budget fit ────────────────────────────────────────────────────────────────
BUDGET_FIT_LEVELS: List[str] = ["good_fit", "stretch", "beyond_budget"]

# ── Project types ─────────────────────────────────────────────────────────────
PROJECT_TYPES: List[str] = ["shot_design", "audience_test"]

# ── Knowledge base categories ─────────────────────────────────────────────────
KB_CATEGORIES: List[str] = ["angle", "shot_type", "framing", "movement", "distance"]

# ── Knowledge base review status ─────────────────────────────────────────────
KB_REVIEW_STATUS: List[str] = ["draft", "reviewed"]

# ── Film familiarity (for personas) ──────────────────────────────────────────
FILM_FAMILIARITY_OPTIONS: List[str] = ["Casual", "Regular", "Enthusiast"]

# ── Video Processing Statuses ─────────────────────────────────────────────────
VIDEO_STATUS_NONE: str = "none"
VIDEO_STATUS_UPLOADED: str = "uploaded"
VIDEO_STATUS_PROCESSING: str = "processing"
VIDEO_STATUS_COMPLETED: str = "completed"
VIDEO_STATUS_FAILED: str = "failed"
VIDEO_PROCESSING_STATUSES: List[str] = [
    VIDEO_STATUS_NONE,
    VIDEO_STATUS_UPLOADED,
    VIDEO_STATUS_PROCESSING,
    VIDEO_STATUS_COMPLETED,
    VIDEO_STATUS_FAILED,
]

# ── Video Constraints ─────────────────────────────────────────────────────────
DEFAULT_MAX_VIDEO_MB: int = 100
ALLOWED_VIDEO_EXTENSIONS: List[str] = [".mp4", ".mov", ".m4v"]
ALLOWED_VIDEO_MIMES: List[str] = ["video/mp4", "video/quicktime", "video/x-m4v"]

# ── Experiment Statuses ───────────────────────────────────────────────────────
EXPERIMENT_STATUS_DRAFT: str = "draft"
EXPERIMENT_STATUS_ACTIVE: str = "active"
EXPERIMENT_STATUS_CLOSED: str = "closed"
EXPERIMENT_STATUSES: List[str] = [
    EXPERIMENT_STATUS_DRAFT,
    EXPERIMENT_STATUS_ACTIVE,
    EXPERIMENT_STATUS_CLOSED,
]

# ── Rating Scale ──────────────────────────────────────────────────────────────
LIKERT_SCALE_MIN: float = 1.0
LIKERT_SCALE_MAX: float = 7.0

# ── LLM providers ────────────────────────────────────────────────────────────
LLM_PROVIDERS: List[str] = ["gemini", "mock"]

# ── Feature names for ai_usage tracking ──────────────────────────────────────
FEATURE_SHOT_DESIGNER = "shot_designer"
FEATURE_AUDIENCE_LENS = "audience_lens"

# ── Field constraints ─────────────────────────────────────────────────────────
SCENE_DESCRIPTION_MIN_CHARS: int = 10
SCENE_DESCRIPTION_MAX_CHARS: int = 2000
BUDGET_NOTES_MAX_CHARS: int = 300
PROJECT_NAME_MAX_CHARS: int = 200
EXPERIMENT_TITLE_MAX_CHARS: int = 200

# ── Shot Designer constraints ─────────────────────────────────────────────────
SHOT_RECS_MIN: int = 4
SHOT_RECS_MAX: int = 5
CHECKLIST_ITEMS_MIN: int = 3
CHECKLIST_ITEMS_MAX: int = 6

# ── Knowledge base retrieval ──────────────────────────────────────────────────
KNOWLEDGE_BASE_RETRIEVAL_LIMIT: int = 12
KNOWLEDGE_BASE_MIN_MATCH: int = 8   # top up with category variety below this
