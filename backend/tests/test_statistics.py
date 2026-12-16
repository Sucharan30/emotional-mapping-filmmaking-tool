"""
tests/test_statistics.py — Automated Unit Tests for Statistical Analysis Engine.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import AudienceFeedback, Experiment, ExperimentResponse, ExperimentScene, Scene
from services.statistics import _compare_two_groups, _compute_descriptive_stats
from tests.conftest import TEST_USER_ID


def test_compute_descriptive_stats():
    """Validates calculation of mean, std_dev, median, and IQR."""
    data = [2.0, 3.0, 4.0, 5.0, 6.0]
    stats = _compute_descriptive_stats(data)
    assert stats is not None
    assert stats.mean == 4.0
    assert stats.median == 4.0
    assert stats.count == 5
    assert stats.min_score == 2.0
    assert stats.max_score == 6.0


def test_compare_two_groups_small_sample():
    """Correctly flags small sample sizes (N < 5) as descriptive only."""
    group_a = [3.0, 4.0, 3.5]
    group_b = [5.0, 6.0, 5.5]
    res = _compare_two_groups("empathy", group_a, group_b)
    assert res.statistically_significant is False
    assert res.test_statistic is None
    assert "Sample N < 5" in res.test_name


@pytest.mark.asyncio
async def test_get_experiment_results_endpoint(async_client: AsyncClient, mock_db_session):
    """Retrieves full comparison matrix for an experiment."""
    scene_a = Scene(id=1, description="Variant A Scene", video_url="https://mock.com/a.mp4")
    scene_b = Scene(id=2, description="Variant B Scene", video_url="https://mock.com/b.mp4")
    es_a = ExperimentScene(experiment_id=1, scene_id=1, variant_label="A", scene=scene_a)
    es_b = ExperimentScene(experiment_id=1, scene_id=2, variant_label="B", scene=scene_b)

    experiment = Experiment(
        id=1,
        project_id=TEST_USER_ID,
        title="Angle Comparison",
        status="active",
        public_code="EXP-STAT01",
        experiment_scenes=[es_a, es_b],
    )

    human_responses = [
        ExperimentResponse(id=1, experiment_id=1, scene_id=1, participant_code="P-1", empathy_rating=5.0, perceived_power_rating=3.0, blame_rating=2.0, emotional_intensity_rating=5.0),
        ExperimentResponse(id=2, experiment_id=1, scene_id=2, participant_code="P-1", empathy_rating=3.0, perceived_power_rating=6.0, blame_rating=4.5, emotional_intensity_rating=4.0),
    ]

    ai_feedback_a = [
        AudienceFeedback(id=1, scene_id=1, empathy_score=5.5, perceived_power_score=3.2, blame_score=2.0, emotional_intensity_score=5.8)
    ]
    ai_feedback_b = [
        AudienceFeedback(id=2, scene_id=2, empathy_score=3.5, perceived_power_score=5.8, blame_score=4.0, emotional_intensity_score=4.5)
    ]

    # Queries:
    # 1. get_experiment_by_id
    # 2. get all responses
    # 3. get ai feedback for scene 1
    # 4. get ai feedback for scene 2
    mock_db_session.execute = AsyncMock(
        side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=experiment)),
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=human_responses)))),
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=ai_feedback_a)))),
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=ai_feedback_b)))),
        ]
    )

    response = await async_client.get("/api/v1/experiments/1/results")
    assert response.status_code == 200
    data = response.json()
    assert data["experiment_id"] == 1
    assert data["total_human_participants"] == 1
    assert len(data["variants"]) == 2
    # Verify Delta calculation (AI Mean - Human Mean)
    var_a = data["variants"][0]
    empathy_metric = var_a["metrics"]["empathy"]
    assert empathy_metric["ai_predicted_mean"] == 5.5
    assert empathy_metric["human_stats"]["mean"] == 5.0
    assert empathy_metric["delta"] == 0.5
    assert empathy_metric["mean_absolute_error"] == 0.5

