"""
routers/public_surveys.py — Public Unauthenticated Participant Survey Router.

This router is INTENTIONALLY PUBLIC to allow human study participants
to view experiment scene variations and submit evaluations without
requiring a filmmaker account or Supabase login.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db
from schemas import (
    ParticipantSurveyResponseOut,
    ParticipantSurveySubmission,
    PublicSurveyInfoResponse,
)
from services import public_surveys as survey_service
from storage import StorageProvider, get_storage

router = APIRouter(prefix="/public/experiments", tags=["public-surveys"])


@router.get("/{experiment_code}", response_model=PublicSurveyInfoResponse)
async def get_public_survey(
    experiment_code: str,
    db: AsyncSession = Depends(get_db),
    storage: StorageProvider = Depends(get_storage),
):
    """
    Public endpoint: Retrieves experiment title, description, and scene variants
    for participants taking the survey.
    Does not expose filmmaker user ID, hypotheses, or AI predictions.
    """
    try:
        return await survey_service.get_public_survey_info(db, experiment_code, storage=storage)
    except survey_service.ExperimentInactiveError as ie:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "experiment_inactive", "message": ie.message},
        )
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "experiment_not_found", "message": str(ve)},
        )


@router.post("/{experiment_code}/submit", response_model=ParticipantSurveyResponseOut)
async def submit_survey_response(
    experiment_code: str,
    submission: ParticipantSurveySubmission,
    db: AsyncSession = Depends(get_db),
):
    """
    Public endpoint: Submits anonymous participant Likert ratings (1-7) for experiment scene variants.
    Validates active experiment status, scene membership, and prevents duplicate submissions.
    """
    try:
        return await survey_service.submit_participant_survey(
            db, experiment_code, submission
        )
    except survey_service.ExperimentInactiveError as ie:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "experiment_inactive", "message": ie.message},
        )
    except survey_service.DuplicateSubmissionError as de:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "duplicate_submission", "message": de.message},
        )
    except ValueError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_submission", "message": str(ve)},
        )

