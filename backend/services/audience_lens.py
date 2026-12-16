"""
services/audience_lens.py — Persona-based Audience Simulation Service.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from constants import (
    FEATURE_AUDIENCE_LENS,
    LIKERT_SCALE_MAX,
    LIKERT_SCALE_MIN,
    VIDEO_STATUS_COMPLETED,
    VIDEO_STATUS_FAILED,
    VIDEO_STATUS_PROCESSING,
)
from llm.base import LLMError, LLMProvider, LLMValidationError
from models import AiUsage, AudienceFeedback, Persona, Scene
from prompts.audience_lens import AUDIENCE_SIMULATION_SYSTEM_PROMPT
from schemas import (
    AudienceFeedbackResponse,
    AudienceSimulationResponse,
    LLMAudienceSimulationOutput,
    PersonaResponse,
)
from services.scenes import get_scene_by_id

logger = logging.getLogger(__name__)


class UnprocessedVideoError(Exception):
    """Raised when attempting audience simulation before video analysis is completed."""
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class PersonaNotFoundError(Exception):
    """Raised when requested persona IDs do not exist."""
    def __init__(self, message: str = "One or more requested personas could not be found.") -> None:
        super().__init__(message)
        self.message = message


async def simulate_audience_response(
    db: AsyncSession,
    user_id: Optional[uuid.UUID],
    scene_id: int,
    persona_ids: List[int],
    llm: LLMProvider,
) -> AudienceSimulationResponse:
    """
    Simulates audience response for a scene across selected personas:
    1. Verifies scene existence and ownership.
    2. Validates that actual video analysis is complete (does not simulate failed/unprocessed videos).
    3. Fetches target personas.
    4. Builds contextual prompt combining video visual dynamics + narrative context + persona profiles.
    5. Calls LLM with structured output schema.
    6. Persists individual persona feedback into `audience_feedback` table.
    7. Records AI usage.
    """
    # 1. Fetch Scene & Verify Ownership
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        raise ValueError("Scene not found or access denied.")

    # 2. Enforce Video Analysis Readiness
    if scene.video_processing_status == VIDEO_STATUS_PROCESSING:
        raise UnprocessedVideoError(
            "Video analysis is currently in progress. Please wait for processing to complete before simulating audience response."
        )
    if scene.video_processing_status == VIDEO_STATUS_FAILED:
        raise UnprocessedVideoError(
            f"Cannot simulate audience response because video analysis failed: {scene.video_error_message or 'Unknown error'}. Please re-upload or re-analyze the clip."
        )
    if not scene.video_analysis:
        raise UnprocessedVideoError(
            "No video analysis found for this scene. Upload a video clip and complete visual analysis first."
        )

    # 3. Retrieve Personas
    persona_query = select(Persona).where(Persona.id.in_(persona_ids))
    persona_result = await db.execute(persona_query)
    personas: Sequence[Persona] = persona_result.scalars().all()

    if not personas:
        raise PersonaNotFoundError()

    found_ids = {p.id for p in personas}
    missing_ids = set(persona_ids) - found_ids
    if missing_ids:
        logger.warning("Some requested persona IDs not found: %s", missing_ids)

    # 4. Construct Contextual User Prompt
    video_summary = scene.video_analysis.get("visual_summary", "Not available")
    dominant_atmosphere = scene.video_analysis.get("dominant_atmosphere", "Not available")
    character_dynamics = "\n".join(f"- {cd}" for cd in scene.video_analysis.get("character_dynamics", []))
    cinematography_notes = "\n".join(f"- {co}" for co in scene.video_analysis.get("cinematography_observations", []))

    persona_profiles_text = []
    for p in personas:
        persona_profiles_text.append(
            f"Persona ID: {p.id}\n"
            f"Name: {p.name}\n"
            f"Age Range: {p.age_range or 'Unspecified'} | Region: {p.region or 'Global'}\n"
            f"Language: {p.language or 'Multilingual'} | Film Familiarity: {p.film_familiarity or 'Regular'}\n"
            f"Cultural Context: {p.cultural_context or 'General contemporary viewer'}\n"
            f"Description: {p.description or 'None'}\n"
        )
    all_personas_formatted = "\n---\n".join(persona_profiles_text)

    user_prompt = f"""SCENE NARRATIVE CONTEXT:
- Description: {scene.description}
- Target Emotion: {scene.target_emotion or 'Neutral / Open'}
- Focal Character: {scene.character_focus or 'Neutral Observer'}

ACTUAL VIDEO VISUAL ANALYSIS (FROM MULTIMODAL INGESTION):
- Visual Summary: {video_summary}
- Atmosphere & Lighting: {dominant_atmosphere}
- Visible Character Actions & Dynamics:
{character_dynamics or 'No specific action breakdown recorded.'}
- Observable Cinematography Choices:
{cinematography_notes or 'No specific camera breakdown recorded.'}

AUDIENCE PERSONAS TO SIMULATE:
{all_personas_formatted}

INSTRUCTIONS:
Evaluate how EACH of the above personas would emotionally and cognitively react to this specific scene.
Rate Empathy, Perceived Power, Blame, and Emotional Intensity strictly on a 1.0 to 7.0 Likert scale.
Provide comprehensive reasoning grounded in the visual evidence and persona background.
"""

    # 5. Call LLM
    output, usage = await llm.generate_structured(
        system_prompt=AUDIENCE_SIMULATION_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=LLMAudienceSimulationOutput,
    )

    # 6. Persist to audience_feedback table
    created_records: List[AudienceFeedback] = []
    persona_map = {p.id: p for p in personas}

    try:
        for pred in output.predictions:
            # Bound check safety
            emp = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(pred.empathy_score)))
            pow_score = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(pred.perceived_power_score)))
            blame = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(pred.blame_score)))
            intensity = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(pred.emotional_intensity_score)))

            feedback_row = AudienceFeedback(
                scene_id=scene.id,
                persona_id=pred.persona_id if pred.persona_id in persona_map else None,
                empathy_score=emp,
                perceived_power_score=pow_score,
                blame_score=blame,
                emotional_intensity_score=intensity,
                overall_interpretation=pred.overall_interpretation,
                reasoning=pred.reasoning,
                model_name=usage.model,
                created_at=datetime.now(timezone.utc),
            )
            db.add(feedback_row)
            created_records.append(feedback_row)

        # Log AI Usage
        usage_log = AiUsage(
            user_id=user_id,
            feature=FEATURE_AUDIENCE_LENS,
            model_name=usage.model,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            created_at=datetime.now(timezone.utc),
        )
        db.add(usage_log)
        await db.commit()

        for r in created_records:
            await db.refresh(r)

    except Exception as exc:
        await db.rollback()
        logger.error("Failed to commit audience feedback: %s", exc)
        raise

    # 7. Format Response
    response_items: List[AudienceFeedbackResponse] = []
    for r in created_records:
        persona_obj = persona_map.get(r.persona_id) if r.persona_id else None
        response_items.append(
            AudienceFeedbackResponse(
                id=r.id,
                scene_id=r.scene_id,
                persona_id=r.persona_id,
                persona=PersonaResponse.model_validate(persona_obj) if persona_obj else None,
                empathy_score=r.empathy_score,
                perceived_power_score=r.perceived_power_score,
                blame_score=r.blame_score,
                emotional_intensity_score=r.emotional_intensity_score,
                overall_interpretation=r.overall_interpretation,
                reasoning=r.reasoning,
                model_name=r.model_name,
                created_at=r.created_at,
            )
        )

    return AudienceSimulationResponse(
        scene_id=scene.id,
        results=response_items,
        overall_summary=output.overall_summary,
        model_used=usage.model,
    )


async def get_scene_audience_feedback(
    db: AsyncSession,
    user_id: Optional[uuid.UUID],
    scene_id: int,
) -> tuple[List[AudienceFeedbackResponse], int]:
    """Retrieves saved audience feedback for an authorized scene."""
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        raise ValueError("Scene not found or access denied.")

    query = (
        select(AudienceFeedback)
        .where(AudienceFeedback.scene_id == scene_id)
        .options(selectinload(AudienceFeedback.persona))
        .order_by(AudienceFeedback.created_at.desc())
    )
    result = await db.execute(query)
    feedbacks = result.scalars().all()

    items = []
    for f in feedbacks:
        items.append(
            AudienceFeedbackResponse(
                id=f.id,
                scene_id=f.scene_id,
                persona_id=f.persona_id,
                persona=PersonaResponse.model_validate(f.persona) if f.persona else None,
                empathy_score=f.empathy_score,
                perceived_power_score=f.perceived_power_score,
                blame_score=f.blame_score,
                emotional_intensity_score=f.emotional_intensity_score,
                overall_interpretation=f.overall_interpretation,
                reasoning=f.reasoning,
                model_name=f.model_name,
                created_at=f.created_at,
            )
        )

    return items, len(items)

