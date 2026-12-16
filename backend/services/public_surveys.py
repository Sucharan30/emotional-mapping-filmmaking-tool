"""
services/public_surveys.py — Public Anonymous Participant Survey Intake Service.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from constants import (
    EXPERIMENT_STATUS_ACTIVE,
    LIKERT_SCALE_MAX,
    LIKERT_SCALE_MIN,
)
from models import Experiment, ExperimentResponse, ExperimentScene, Scene
from schemas import (
    ParticipantSurveyResponseOut,
    ParticipantSurveySubmission,
    PublicSurveyInfoResponse,
    PublicSurveyVariantInfo,
)
from services.video_analysis import resolve_scene_video_url
from storage.base import StorageProvider

logger = logging.getLogger(__name__)


class ExperimentInactiveError(Exception):
    """Raised when attempting to access or submit to an inactive/draft/closed experiment."""
    def __init__(self, message: str = "This experiment is not currently accepting public responses.") -> None:
        super().__init__(message)
        self.message = message


class DuplicateSubmissionError(Exception):
    """Raised when a participant code has already submitted responses for an experiment."""
    def __init__(self, message: str = "Responses have already been submitted under this participant code.") -> None:
        super().__init__(message)
        self.message = message


def _generate_participant_code() -> str:
    """Generates an anonymous participant identifier, e.g. 'P-A8F24C19'."""
    return f"P-{uuid.uuid4().hex[:8].upper()}"


async def get_public_survey_info(
    db: AsyncSession,
    public_code: str,
    storage: Optional[StorageProvider] = None,
) -> PublicSurveyInfoResponse:
    """
    Retrieves public experiment details and available scene variants for study participants.
    Excludes internal filmmaker IDs, hypotheses, and AI predictions to prevent experimenter bias.
    Only signs short-lived private video URLs when experiment status == 'active'.
    """
    query = (
        select(Experiment)
        .where(Experiment.public_code == public_code.strip().upper())
        .options(
            selectinload(Experiment.experiment_scenes).selectinload(ExperimentScene.scene)
        )
    )
    result = await db.execute(query)
    experiment = result.scalar_one_or_none()

    if not experiment:
        raise ValueError(f"No experiment found matching public code '{public_code}'.")

    if experiment.status != EXPERIMENT_STATUS_ACTIVE:
        raise ExperimentInactiveError(
            f"Experiment '{experiment.title}' is currently {experiment.status} and not accepting responses."
        )

    variants: list[PublicSurveyVariantInfo] = []
    for es in experiment.experiment_scenes:
        if es.scene:
            video_url, _ = await resolve_scene_video_url(es.scene, storage, expires_in=1800)
            variants.append(
                PublicSurveyVariantInfo(
                    scene_id=es.scene_id,
                    variant_label=es.variant_label,
                    description=es.scene.description,
                    video_url=video_url,
                    notes=es.notes,
                )
            )

    return PublicSurveyInfoResponse(
        experiment_title=experiment.title,
        experiment_description=experiment.description,
        public_code=experiment.public_code,
        status=experiment.status,
        variants=variants,
    )


async def submit_participant_survey(
    db: AsyncSession,
    public_code: str,
    submission: ParticipantSurveySubmission,
) -> ParticipantSurveyResponseOut:
    """
    Accepts anonymous ratings submitted by a study participant:
    1. Validates that experiment exists and is active.
    2. Validates participant code (generates one if omitted).
    3. Prevents duplicate submissions for the same participant code.
    4. Validates that rated scenes belong to this experiment.
    5. Persists Likert ratings into `experiment_responses`.
    """
    # 1. Fetch Experiment
    query = (
        select(Experiment)
        .where(Experiment.public_code == public_code.strip().upper())
        .options(selectinload(Experiment.experiment_scenes))
    )
    result = await db.execute(query)
    experiment = result.scalar_one_or_none()

    if not experiment:
        raise ValueError(f"No experiment found matching public code '{public_code}'.")

    if experiment.status != EXPERIMENT_STATUS_ACTIVE:
        raise ExperimentInactiveError(
            f"Cannot submit ratings: Experiment is currently {experiment.status}."
        )

    valid_scene_ids = {es.scene_id for es in experiment.experiment_scenes}
    if not valid_scene_ids:
        raise ValueError("This experiment has no active scene variants configured.")

    # 2. Participant Code
    participant_code = (
        submission.participant_code.strip().upper()
        if submission.participant_code and submission.participant_code.strip()
        else _generate_participant_code()
    )

    # 3. Duplicate Submission Protection
    existing_resp_query = select(ExperimentResponse.id).where(
        or_(
            ExperimentResponse.experiment_id == experiment.id,
            ExperimentResponse.scene_id.in_(valid_scene_ids),
        ),
        ExperimentResponse.participant_code == participant_code,
    )
    existing_resp = await db.scalar(existing_resp_query)
    if existing_resp is not None:
        raise DuplicateSubmissionError(
            f"Participant code '{participant_code}' has already submitted responses for this experiment."
        )

    # 4. Validate and Persist Ratings
    saved_records = []
    now = datetime.now(timezone.utc)

    for rating_item in submission.ratings:
        if rating_item.scene_id not in valid_scene_ids:
            raise ValueError(
                f"Scene ID {rating_item.scene_id} is not part of experiment '{experiment.public_code}'."
            )

        emp = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(rating_item.empathy_rating)))
        pow_rating = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(rating_item.perceived_power_rating)))
        blame = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(rating_item.blame_rating)))
        intensity = max(LIKERT_SCALE_MIN, min(LIKERT_SCALE_MAX, float(rating_item.emotional_intensity_rating)))

        record = ExperimentResponse(
            experiment_id=experiment.id,
            scene_id=rating_item.scene_id,
            participant_code=participant_code,
            empathy_rating=emp,
            perceived_power_rating=pow_rating,
            blame_rating=blame,
            emotional_intensity_rating=intensity,
            notes=rating_item.notes.strip() if rating_item.notes else None,
            submitted_at=now,
        )
        db.add(record)
        saved_records.append(record)

    await db.commit()

    return ParticipantSurveyResponseOut(
        participant_code=participant_code,
        records_saved=len(saved_records),
        message="Thank you! Your responses have been successfully recorded.",
    )

