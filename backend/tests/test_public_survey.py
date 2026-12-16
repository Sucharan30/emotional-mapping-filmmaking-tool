"""
tests/test_public_survey.py — Automated Unit Tests for Anonymous Public Survey Intake.
Verifies unauthenticated access, Likert validation, duplicate submission prevention, and state checks.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import Experiment, ExperimentResponse, ExperimentScene, Scene
from tests.conftest import TEST_USER_ID


@pytest.mark.asyncio
async def test_get_public_survey_info_active(async_client: AsyncClient, mock_db_session):
    """Anonymous participant can fetch active study and receive fresh signed video URL for private bucket."""
    scene = Scene(
        id=10,
        description="Variant A - Intimate Close-Up",
        video_url=None,
        video_storage_path="scenes/10_abc.mp4",
    )
    exp_scene = ExperimentScene(experiment_id=1, scene_id=10, variant_label="A", scene=scene)
    experiment = Experiment(
        id=1,
        project_id=TEST_USER_ID,
        title="Angle Perception Study",
        description="Public perception experiment",
        status="active",
        public_code="EXP-TEST01",
        experiment_scenes=[exp_scene],
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=experiment))
    )

    response = await async_client.get("/api/v1/public/experiments/EXP-TEST01")
    assert response.status_code == 200
    data = response.json()
    assert data["experiment_title"] == "Angle Perception Study"
    assert data["public_code"] == "EXP-TEST01"
    assert len(data["variants"]) == 1
    assert data["variants"][0]["variant_label"] == "A"
    assert "/object/sign/scene-videos/scenes/10_abc.mp4" in data["variants"][0]["video_url"]
    # Ensure confidential filmmaker data is NOT leaked to public
    assert "user_id" not in data
    assert "hypothesis" not in data


@pytest.mark.asyncio
async def test_get_public_survey_info_closed_rejected(async_client: AsyncClient, mock_db_session):
    """Rejects public access if experiment is closed."""
    experiment = Experiment(
        id=1,
        project_id=TEST_USER_ID,
        title="Closed Study",
        status="closed",
        public_code="EXP-CLOSED",
        experiment_scenes=[],
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=experiment))
    )

    response = await async_client.get("/api/v1/public/experiments/EXP-CLOSED")
    assert response.status_code == 403
    data = response.json()
    assert data["error"]["code"] == "experiment_inactive"


@pytest.mark.asyncio
async def test_submit_survey_response_success(async_client: AsyncClient, mock_db_session):
    """Anonymous participant submits valid Likert ratings."""
    exp_scene = ExperimentScene(experiment_id=1, scene_id=10, variant_label="A")
    experiment = Experiment(
        id=1,
        project_id=TEST_USER_ID,
        title="Angle Study",
        status="active",
        public_code="EXP-ACTIVE",
        experiment_scenes=[exp_scene],
    )

    # 1. Fetch experiment -> 2. Check duplicate participant code
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=experiment))
    )
    mock_db_session.scalar = AsyncMock(return_value=None)  # No existing submission

    payload = {
        "participant_code": "P-PARTICIPANT01",
        "ratings": [
            {
                "scene_id": 10,
                "empathy_rating": 6.5,
                "perceived_power_rating": 3.0,
                "blame_rating": 1.5,
                "emotional_intensity_rating": 5.0,
                "notes": "Felt deep sympathy for the seated character.",
            }
        ],
    }
    response = await async_client.post("/api/v1/public/experiments/EXP-ACTIVE/submit", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["participant_code"] == "P-PARTICIPANT01"
    assert data["records_saved"] == 1
    assert mock_db_session.commit.called


@pytest.mark.asyncio
async def test_submit_survey_duplicate_rejected(async_client: AsyncClient, mock_db_session):
    """Rejects duplicate submission for the same participant code."""
    exp_scene = ExperimentScene(experiment_id=1, scene_id=10, variant_label="A")
    experiment = Experiment(
        id=1,
        project_id=TEST_USER_ID,
        title="Angle Study",
        status="active",
        public_code="EXP-ACTIVE",
        experiment_scenes=[exp_scene],
    )

    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=experiment))
    )
    mock_db_session.scalar = AsyncMock(return_value=99)  # Already submitted

    payload = {
        "participant_code": "P-ALREADY-SUBMITTED",
        "ratings": [
            {
                "scene_id": 10,
                "empathy_rating": 5.0,
                "perceived_power_rating": 5.0,
                "blame_rating": 5.0,
                "emotional_intensity_rating": 5.0,
            }
        ],
    }
    response = await async_client.post("/api/v1/public/experiments/EXP-ACTIVE/submit", json=payload)
    assert response.status_code == 409
    data = response.json()
    assert data["error"]["code"] == "duplicate_submission"


@pytest.mark.asyncio
async def test_submit_survey_invalid_likert_rating(async_client: AsyncClient):
    """Rejects rating if score is out of 1.0 to 7.0 Likert range."""
    payload = {
        "ratings": [
            {
                "scene_id": 10,
                "empathy_rating": 8.5,  # Exceeds max 7.0
                "perceived_power_rating": 4.0,
                "blame_rating": 2.0,
                "emotional_intensity_rating": 3.0,
            }
        ],
    }
    response = await async_client.post("/api/v1/public/experiments/EXP-ANY/submit", json=payload)
    assert response.status_code == 422
    data = response.json()
    assert data["error"]["code"] == "validation_error"

