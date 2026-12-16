"""
schemas.py — Pydantic v2 request/response models for Emotional Mapping.

Reconciled to match live Supabase database identifiers:
  - projects.id: UUID
  - scenes.id, shot_recommendations.id, knowledge_base.id: int
  - personas.id, audience_feedback.id: int
  - experiments.id, experiment_scenes.id, experiment_responses.id: int
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field, field_validator

from constants import (
    BUDGET_FIT_LEVELS,
    BUDGET_LEVELS,
    CHARACTER_FOCUS_OPTIONS,
    COMPLEXITY_LEVELS,
    EMOTIONS,
    EXPERIMENT_STATUSES,
    EXPERIMENT_TITLE_MAX_CHARS,
    FILM_FAMILIARITY_OPTIONS,
    KB_CATEGORIES,
    KB_REVIEW_STATUS,
    LIKERT_SCALE_MAX,
    LIKERT_SCALE_MIN,
    PROJECT_TYPES,
    BUDGET_NOTES_MAX_CHARS,
    PROJECT_NAME_MAX_CHARS,
    SCENE_DESCRIPTION_MAX_CHARS,
    SCENE_DESCRIPTION_MIN_CHARS,
    VIDEO_PROCESSING_STATUSES,
)


# ── Auth ──────────────────────────────────────────────────────────────────────

class AuthMeResponse(BaseModel):
    id: Optional[uuid.UUID] = None
    email: Optional[str] = None
    auth_enabled: bool = False
    mode: str = "local"


# ── Meta ──────────────────────────────────────────────────────────────────────

class MetaOptionsResponse(BaseModel):
    emotions: List[str]
    budget_levels: List[str]
    character_focus_options: List[str]
    complexity_levels: List[str]
    budget_fit_levels: List[str]
    project_types: List[str]
    kb_categories: List[str]
    kb_review_status: List[str]
    film_familiarity_options: List[str]
    video_processing_statuses: List[str]
    experiment_statuses: List[str]


# ── Projects ──────────────────────────────────────────────────────────────────

class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=PROJECT_NAME_MAX_CHARS)
    type: str = Field("shot_design")
    description: Optional[str] = None

    @field_validator("type")
    @classmethod
    def type_must_be_valid(cls, v: str) -> str:
        if v not in PROJECT_TYPES:
            raise ValueError(f"type must be one of: {PROJECT_TYPES}")
        return v


class ProjectUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=PROJECT_NAME_MAX_CHARS)
    description: Optional[str] = None


class ProjectResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: uuid.UUID
    user_id: Optional[uuid.UUID] = None
    name: str
    type: Optional[str] = "shot_design"
    description: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    scenes: Optional[List[SceneResponse]] = None


# ── Scenes ────────────────────────────────────────────────────────────────────

class SceneCreate(BaseModel):
    project_id: uuid.UUID
    description: str = Field(
        ...,
        min_length=SCENE_DESCRIPTION_MIN_CHARS,
        max_length=SCENE_DESCRIPTION_MAX_CHARS,
    )
    target_emotion: Optional[str] = None
    character_focus: Optional[str] = None
    production_budget: str = Field("medium")
    budget_notes: Optional[str] = Field(None, max_length=BUDGET_NOTES_MAX_CHARS)

    @field_validator("target_emotion")
    @classmethod
    def emotion_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in EMOTIONS:
            raise ValueError(f"target_emotion must be one of: {EMOTIONS}")
        return v

    @field_validator("character_focus")
    @classmethod
    def focus_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in CHARACTER_FOCUS_OPTIONS:
            raise ValueError(f"character_focus must be one of: {CHARACTER_FOCUS_OPTIONS}")
        return v

    @field_validator("production_budget")
    @classmethod
    def budget_must_be_valid(cls, v: str) -> str:
        if v not in BUDGET_LEVELS:
            raise ValueError(f"production_budget must be one of: {BUDGET_LEVELS}")
        return v


class SceneUpdate(BaseModel):
    description: Optional[str] = Field(
        None,
        min_length=SCENE_DESCRIPTION_MIN_CHARS,
        max_length=SCENE_DESCRIPTION_MAX_CHARS,
    )
    target_emotion: Optional[str] = None
    character_focus: Optional[str] = None
    production_budget: Optional[str] = None
    budget_notes: Optional[str] = Field(None, max_length=BUDGET_NOTES_MAX_CHARS)

    @field_validator("target_emotion")
    @classmethod
    def emotion_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in EMOTIONS:
            raise ValueError(f"target_emotion must be one of: {EMOTIONS}")
        return v

    @field_validator("character_focus")
    @classmethod
    def focus_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in CHARACTER_FOCUS_OPTIONS:
            raise ValueError(f"character_focus must be one of: {CHARACTER_FOCUS_OPTIONS}")
        return v

    @field_validator("production_budget")
    @classmethod
    def budget_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in BUDGET_LEVELS:
            raise ValueError(f"production_budget must be one of: {BUDGET_LEVELS}")
        return v


class SceneResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    project_id: uuid.UUID
    description: str
    target_emotion: Optional[str] = None
    character_focus: Optional[str] = None
    production_budget: Optional[str] = "medium"
    budget_notes: Optional[str] = None
    video_url: Optional[str] = None
    video_storage_path: Optional[str] = None
    video_processing_status: Optional[str] = "none"
    video_error_message: Optional[str] = None
    video_analysis: Optional[Any] = None
    experiment_group_id: Optional[int] = None
    variant_label: Optional[str] = None
    created_at: Optional[datetime] = None
    shot_recommendations: Optional[List[ShotRecommendationResponse]] = None


class PaginatedScenesResponse(BaseModel):
    items: List[SceneResponse]
    total: int
    limit: int
    offset: int


# ── Knowledge Base ────────────────────────────────────────────────────────────

class KnowledgeBaseResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    technique_name: str
    category: Optional[str] = "general"
    visual_characteristic: Optional[str] = ""
    potential_emotions: Optional[List[str]] = Field(default_factory=list)
    context_note: Optional[str] = ""
    example_scene: Optional[str] = None
    equipment_needs: Optional[str] = None
    typical_complexity: Optional[str] = "Low"
    review_status: Optional[str] = "draft"
    source_note: Optional[str] = None
    created_at: Optional[datetime] = None


class KnowledgeBaseListResponse(BaseModel):
    model_config = {"from_attributes": True}

    items: List[KnowledgeBaseResponse]
    total: int
    limit: int
    offset: int


# ── Shot Recommendations (Module 1) ───────────────────────────────────────────

class ProductionComplexity(BaseModel):
    level: str
    reason: str

    @field_validator("level")
    @classmethod
    def level_must_be_valid(cls, v: str) -> str:
        if v not in COMPLEXITY_LEVELS:
            raise ValueError(f"level must be one of: {COMPLEXITY_LEVELS}")
        return v


class BudgetFit(BaseModel):
    level: str
    reason: str

    @field_validator("level")
    @classmethod
    def level_must_be_valid(cls, v: str) -> str:
        if v not in BUDGET_FIT_LEVELS:
            raise ValueError(f"level must be one of: {BUDGET_FIT_LEVELS}")
        return v


class LLMShotRecommendation(BaseModel):
    """Schema the LLM must output for each recommendation."""
    rank: int
    perspective_name: str
    reasoning: str
    visual_checklist: List[str]
    context_caveat: str
    production_complexity: ProductionComplexity
    budget_fit: BudgetFit
    knowledge_base_ids: List[Any] = Field(default_factory=list)


class LLMShotDesignerOutput(BaseModel):
    """Top-level schema the LLM must output for Shot Designer."""
    recommendations: List[LLMShotRecommendation]


class ShotRecommendationResponse(BaseModel):
    model_config = {"from_attributes": True, "protected_namespaces": ()}

    id: int
    scene_id: int
    rank: int
    perspective_name: str
    reasoning: str
    visual_checklist: List[str]
    context_caveat: str
    production_complexity_level: str
    production_complexity_reason: str
    budget_fit: str
    budget_fit_reason: str
    knowledge_base_ids: List[Any]
    model_name: Optional[str] = None
    created_at: Optional[datetime] = None


class ShotDesignerRequest(BaseModel):
    scene_id: int


class ShotDesignerResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    scene_id: int
    recommendations: List[ShotRecommendationResponse]
    model_used: Optional[str] = None


# ── Video Ingestion & Analysis (Module 2) ─────────────────────────────────────

class VideoUploadResponse(BaseModel):
    scene_id: int
    video_url: str
    storage_path: str
    video_processing_status: str
    message: str


class VideoProcessingStatusResponse(BaseModel):
    scene_id: int
    video_url: Optional[str] = None
    status: str
    error_message: Optional[str] = None
    video_analysis: Optional[Any] = None


class VideoAnalysisResult(BaseModel):
    """Structured result produced by Gemini multimodal video analysis."""
    visual_summary: str = Field(..., description="High-level description of visible narrative action")
    dominant_atmosphere: str = Field(..., description="Lighting, mood, tone, and environment aesthetic")
    character_dynamics: List[str] = Field(default_factory=list, description="Key visible character interactions, body language, and expressions")
    cinematography_observations: List[str] = Field(default_factory=list, description="Camera framing, shot sizes, angle, and visible camera movement")
    emotional_valence: str = Field(..., description="Overall perceived emotional resonance (e.g. tense, intimate, claustrophobic)")
    limitations: Optional[str] = Field(None, description="Any visual ambiguities or aspects that cannot be determined with certainty")


# ── Personas (Module 2) ───────────────────────────────────────────────────────

class PersonaCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    age_range: Optional[str] = Field(None, max_length=60)
    region: Optional[str] = Field(None, max_length=120)
    language: Optional[str] = Field(None, max_length=120)
    cultural_context: Optional[str] = Field(None, max_length=600)
    film_familiarity: Optional[str] = Field(None, max_length=60)
    description: Optional[str] = Field(None, max_length=1000)


class PersonaResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    name: str
    age_range: Optional[str] = None
    region: Optional[str] = None
    language: Optional[str] = None
    cultural_context: Optional[str] = None
    film_familiarity: Optional[str] = None
    description: Optional[str] = None
    created_at: Optional[datetime] = None


class PersonaListResponse(BaseModel):
    items: List[PersonaResponse]
    total: int


# ── Audience Simulation (Module 2) ───────────────────────────────────────────

class AudienceSimulationRequest(BaseModel):
    persona_ids: List[int] = Field(..., min_length=1, description="List of persona IDs to simulate audience reaction with")


class LLMPersonaPredictionItem(BaseModel):
    """Single persona appraisal output by LLM."""
    persona_id: int
    empathy_score: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    perceived_power_score: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    blame_score: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    emotional_intensity_score: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    overall_interpretation: str
    reasoning: str


class LLMAudienceSimulationOutput(BaseModel):
    """Top-level schema returned by Gemini for audience simulation."""
    predictions: List[LLMPersonaPredictionItem]
    overall_summary: Optional[str] = None
    limitations_note: Optional[str] = None


class AudienceFeedbackResponse(BaseModel):
    model_config = {"from_attributes": True, "protected_namespaces": ()}

    id: int
    scene_id: int
    persona_id: Optional[int] = None
    persona: Optional[PersonaResponse] = None
    empathy_score: Optional[float] = None
    perceived_power_score: Optional[float] = None
    blame_score: Optional[float] = None
    emotional_intensity_score: Optional[float] = None
    overall_interpretation: Optional[str] = None
    reasoning: Optional[str] = None
    model_name: Optional[str] = None
    created_at: Optional[datetime] = None


class AudienceSimulationResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    scene_id: int
    results: List[AudienceFeedbackResponse]
    overall_summary: Optional[str] = None
    model_used: Optional[str] = None


class SceneAudienceFeedbackListResponse(BaseModel):
    items: List[AudienceFeedbackResponse]
    total: int


# ── Experiments & Variants (Module 3) ─────────────────────────────────────────

class ExperimentCreate(BaseModel):
    project_id: uuid.UUID
    title: str = Field(..., min_length=1, max_length=EXPERIMENT_TITLE_MAX_CHARS)
    description: Optional[str] = None
    hypothesis: Optional[str] = None


class ExperimentUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=EXPERIMENT_TITLE_MAX_CHARS)
    description: Optional[str] = None
    hypothesis: Optional[str] = None
    status: Optional[str] = None

    @field_validator("status")
    @classmethod
    def status_must_be_valid(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in EXPERIMENT_STATUSES:
            raise ValueError(f"status must be one of: {EXPERIMENT_STATUSES}")
        return v


class ExperimentSceneLinkRequest(BaseModel):
    scene_id: int
    variant_label: str = Field("A", description="Variant identifier (e.g. 'A', 'B')")
    notes: Optional[str] = None


class ExperimentSceneResponse(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    experiment_id: int
    scene_id: int
    variant_label: str
    notes: Optional[str] = None
    created_at: Optional[datetime] = None
    scene: Optional[SceneResponse] = None


class ExperimentResponseOut(BaseModel):
    model_config = {"from_attributes": True}

    id: int
    project_id: uuid.UUID
    title: str
    description: Optional[str] = None
    hypothesis: Optional[str] = None
    status: str
    public_code: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    experiment_scenes: Optional[List[ExperimentSceneResponse]] = None


class ExperimentListResponse(BaseModel):
    items: List[ExperimentResponseOut]
    total: int


# ── Anonymous Public Survey (Module 3) ────────────────────────────────────────

class PublicSurveyVariantInfo(BaseModel):
    scene_id: int
    variant_label: str
    description: str
    video_url: Optional[str] = None
    notes: Optional[str] = None


class PublicSurveyInfoResponse(BaseModel):
    experiment_title: str
    experiment_description: Optional[str] = None
    public_code: str
    status: str
    variants: List[PublicSurveyVariantInfo]


class ParticipantVariantRating(BaseModel):
    scene_id: int
    empathy_rating: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    perceived_power_rating: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    blame_rating: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    emotional_intensity_rating: float = Field(..., ge=LIKERT_SCALE_MIN, le=LIKERT_SCALE_MAX)
    notes: Optional[str] = Field(None, max_length=1000)


class ParticipantSurveySubmission(BaseModel):
    participant_code: Optional[str] = Field(None, description="Optional participant identifier. Generated automatically if omitted.")
    ratings: List[ParticipantVariantRating] = Field(..., min_length=1)


class ParticipantSurveyResponseOut(BaseModel):
    participant_code: str
    records_saved: int
    message: str


# ── Statistical Analysis & Results (Module 3) ─────────────────────────────────

class DescriptiveStats(BaseModel):
    mean: float
    std_dev: float
    median: float
    iqr: float
    min_score: float
    max_score: float
    count: int


class MetricSummary(BaseModel):
    metric_name: str
    ai_predicted_mean: Optional[float] = None
    human_stats: Optional[DescriptiveStats] = None
    delta: Optional[float] = None  # AI Mean - Human Mean
    mean_absolute_error: Optional[float] = None


class VariantComparisonStats(BaseModel):
    metric_name: str
    variant_a_mean: float
    variant_b_mean: float
    mean_difference: float
    test_name: str
    test_statistic: Optional[float] = None
    p_value: Optional[float] = None
    statistically_significant: bool
    interpretation: str


class VariantAnalysisSummary(BaseModel):
    scene_id: int
    variant_label: str
    scene_description: str
    video_url: Optional[str] = None
    human_response_count: int
    ai_prediction_count: int
    metrics: Dict[str, MetricSummary]


class ExperimentResultsResponse(BaseModel):
    experiment_id: int
    title: str
    hypothesis: Optional[str] = None
    status: str
    public_code: str
    total_human_participants: int
    variants: List[VariantAnalysisSummary]
    variant_comparisons: Optional[List[VariantComparisonStats]] = None
    overall_interpretation: str
    methodological_limitations: List[str]


# ── Pagination & Uniform Error Models ─────────────────────────────────────────

class PaginatedProjectsResponse(BaseModel):
    items: List[ProjectResponse]
    total: int
    limit: int
    offset: int


class ErrorDetail(BaseModel):
    code: str
    message: str
    details: Optional[Any] = None


class ErrorResponse(BaseModel):
    error: ErrorDetail


# Rebuild forward references
ProjectResponse.model_rebuild()
SceneResponse.model_rebuild()
ExperimentResponseOut.model_rebuild()
VariantAnalysisSummary.model_rebuild()
