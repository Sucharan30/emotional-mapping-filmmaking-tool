"""
tests/test_experiments.py — Automated Unit Tests for Psychology Experiment Lifecycle.
"""

from __future__ import annotations

import uuid
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import Experiment, ExperimentScene, Project, Scene
from tests.conftest import TEST_USER_ID


@pytest.mark.asyncio
async def test_create_experiment_success(async_client: AsyncClient, mock_db_session):
    """Successfully creates experiment under authorized project."""
    project = Project(id=TEST_USER_ID, name="Interrogation Film", user_id=TEST_USER_ID)
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=project))
    )

    payload = {
        "project_id": str(TEST_USER_ID),
        "title": "Camera Angle Perception Study",
        "description": "Comparing high-angle vulnerability vs. eye-level neutrality.",
        "hypothesis": "High-angle framing increases empathy and reduces moral blame attribution.",
    }
    response = await async_client.post("/api/v1/experiments", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["title"] == "Camera Angle Perception Study"
    assert data["status"] == "draft"
    assert data["public_code"].startswith("EXP-")
    assert mock_db_session.commit.called


@pytest.mark.asyncio
async def test_create_experiment_invalid_project(async_client: AsyncClient, mock_db_session):
    """Rejects experiment creation if project does not exist or access denied."""
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None))
    )

    payload = {
        "project_id": str(uuid.uuid4()),
        "title": "Unauthorized Experiment",
    }
    response = await async_client.post("/api/v1/experiments", json=payload)
    assert response.status_code == 404
    data = response.json()
    assert data["error"]["code"] == "project_not_found"


@pytest.mark.asyncio
async def test_create_experiment_requires_real_supabase_user(async_client: AsyncClient, mock_db_session):
    """Maps experiments_user_id_fkey IntegrityError to clear HTTP 403 real_user_required."""
    from sqlalchemy.exc import IntegrityError

    project = Project(id=TEST_USER_ID, name="Interrogation Film", user_id=None)
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=project))
    )
    mock_db_session.commit = AsyncMock(
        side_effect=IntegrityError("INSERT", {}, Exception("experiments_user_id_fkey"))
    )

    payload = {
        "project_id": str(TEST_USER_ID),
        "title": "Dev Mode FK Failure Study",
    }
    response = await async_client.post("/api/v1/experiments", json=payload)
    assert response.status_code == 403
    data = response.json()
    assert data["error"]["code"] == "real_user_required"
    assert mock_db_session.rollback.called


@pytest.mark.asyncio
async def test_create_experiment_without_auth_uses_null_user_id(
    async_client: AsyncClient, mock_db_session, monkeypatch
):
    """When running in auth-free local mode, experiment creation sets user_id=None (no fake UUID)."""
    from auth import dependencies as auth_deps
    from datetime import datetime, timezone
    from main import app
    from auth.dependencies import get_optional_user
    from models import Experiment

    monkeypatch.setattr(auth_deps.settings, "auth_mode", "disabled")
    app.dependency_overrides.pop(get_optional_user, None)

    project = Project(id=TEST_USER_ID, name="No-Auth Study Film", user_id=None)
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=project))
    )

    added_objects = []

    def _capture_add(obj):
        added_objects.append(obj)

    async def _fake_refresh(obj):
        if isinstance(obj, Experiment):
            if getattr(obj, "id", None) is None:
                obj.id = 42
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now(timezone.utc)
            if getattr(obj, "updated_at", None) is None:
                obj.updated_at = datetime.now(timezone.utc)

    mock_db_session.add = MagicMock(side_effect=_capture_add)
    mock_db_session.refresh = AsyncMock(side_effect=_fake_refresh)

    payload = {
        "project_id": str(TEST_USER_ID),
        "title": "Auth-Free Perspective Experiment",
        "description": "Comparing empathy vs power framing locally.",
    }
    response = await async_client.post("/api/v1/experiments", json=payload)

    assert response.status_code == 201
    data = response.json()
    assert data["id"] == 42
    assert data["status"] == "draft"
    assert data["title"] == "Auth-Free Perspective Experiment"
    assert len(added_objects) == 1
    assert isinstance(added_objects[0], Experiment)
    assert added_objects[0].user_id is None


@pytest.mark.asyncio
async def test_link_scene_variant(async_client: AsyncClient, mock_db_session):
    """Links scene variant A to an experiment."""
    experiment = Experiment(
        id=1,
        user_id=TEST_USER_ID,
        project_id=TEST_USER_ID,
        title="Study",
        status="draft",
        public_code="EXP-TEST01",
    )
    scene = Scene(id=10, project_id=TEST_USER_ID, description="Variant A scene")

    # Sequence of DB calls: get experiment -> get scene -> check duplicate
    mock_db_session.execute = AsyncMock(
        side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=experiment)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=scene)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ]
    )

    payload = {
        "scene_id": 10,
        "variant_label": "A",
        "notes": "Low-angle framing version",
    }
    response = await async_client.post("/api/v1/experiments/1/scenes", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["variant_label"] == "A"
    assert data["scene_id"] == 10
    assert mock_db_session.commit.called


@pytest.mark.asyncio
async def test_update_experiment_status(async_client: AsyncClient, mock_db_session):
    """Updates experiment status from draft to active."""
    experiment = Experiment(
        id=1,
        user_id=TEST_USER_ID,
        project_id=TEST_USER_ID,
        title="Study",
        status="draft",
        public_code="EXP-TEST01",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=experiment))
    )

    payload = {"status": "active"}
    response = await async_client.patch("/api/v1/experiments/1", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "active"

