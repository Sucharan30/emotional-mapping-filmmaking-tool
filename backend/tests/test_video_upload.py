"""
tests/test_video_upload.py — Automated Unit Tests for Video Upload and Validation.
Tests file formats, size boundaries, storage integration, and error handling.
NOTE: Unit tests only. External services are completely mocked.
"""

from __future__ import annotations

import io
from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import Project, Scene
from tests.conftest import TEST_USER_ID


@pytest.mark.asyncio
async def test_upload_video_invalid_extension(async_client: AsyncClient, mock_db_session):
    """Rejects upload if extension is not .mp4 or .mov."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="A tense confrontation in an interrogation room.",
        production_budget="medium",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    files = {"file": ("clip.avi", b"fake-avi-bytes", "video/x-msvideo")}
    response = await async_client.post("/api/v1/scenes/1/video", files=files)
    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "invalid_video"
    assert "Invalid video extension" in data["error"]["message"]


@pytest.mark.asyncio
async def test_upload_video_empty_file(async_client: AsyncClient, mock_db_session):
    """Rejects empty (0 bytes) upload."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="A tense confrontation in an interrogation room.",
        production_budget="medium",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    files = {"file": ("empty.mp4", b"", "video/mp4")}
    response = await async_client.post("/api/v1/scenes/1/video", files=files)
    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "invalid_video"
    assert "empty" in data["error"]["message"].lower()


@pytest.mark.asyncio
async def test_upload_video_success(async_client: AsyncClient, mock_db_session):
    """Successfully accepts MP4 file, updates scene, and returns public URL."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="A tense confrontation in an interrogation room.",
        production_budget="medium",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    fake_mp4 = b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 1024
    files = {"file": ("test_clip.mp4", fake_mp4, "video/mp4")}
    response = await async_client.post("/api/v1/scenes/1/video", files=files)

    assert response.status_code == 200
    data = response.json()
    assert data["scene_id"] == 1
    assert "video_url" in data
    assert "/object/sign/" in data["video_url"]
    assert data["storage_path"].startswith("scenes/1_")
    assert scene.video_url is None
    assert data["video_processing_status"] == "uploaded"
    assert mock_db_session.commit.called


@pytest.mark.asyncio
async def test_get_video_status(async_client: AsyncClient, mock_db_session, fake_storage):
    """Refreshes a short-lived signed URL dynamically when checking video status."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene with private stored video",
        video_url=None,
        video_storage_path="scenes/1.mp4",
        video_processing_status="completed",
        video_analysis={"visual_summary": "Intimate dialogue under warm lamp."},
    )
    fake_storage.files["scene-videos/scenes/1.mp4"] = b"video-data"
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    response = await async_client.get("/api/v1/scenes/1/video-status")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "completed"
    assert "/object/sign/scene-videos/scenes/1.mp4" in data["video_url"]
    assert data["video_analysis"]["visual_summary"] == "Intimate dialogue under warm lamp."

