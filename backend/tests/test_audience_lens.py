"""
tests/test_audience_lens.py — Automated Unit Tests for Audience Simulation and Video Analysis.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import AudienceFeedback, Persona, Scene
from tests.conftest import TEST_USER_ID


@pytest.mark.asyncio
async def test_trigger_video_analysis_no_video(async_client: AsyncClient, mock_db_session):
    """Rejects visual analysis if scene has no video uploaded."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene with no video clip",
        video_url=None,
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    response = await async_client.post("/api/v1/scenes/1/analyze-video")
    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "no_video"


@pytest.mark.asyncio
async def test_trigger_video_analysis_downloads_actual_storage_bytes(
    async_client: AsyncClient, mock_db_session, fake_storage, fake_llm
):
    """Downloads real video bytes from Supabase Storage before invoking LLM."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene with stored video clip",
        video_url="https://mock.supabase.co/storage/v1/object/public/scene-videos/scenes/1_real.mov",
        video_storage_path="scenes/1_real.mov",
        video_processing_status="uploaded",
    )
    fake_storage.files["scene-videos/scenes/1_real.mov"] = b"REAL_MOV_BINARY_STREAM"

    captured = {}
    orig_analyze = fake_llm.analyze_video

    async def spy_analyze(system_prompt, user_prompt, video_bytes, mime_type, response_model):
        captured["video_bytes"] = video_bytes
        captured["mime_type"] = mime_type
        return await orig_analyze(system_prompt, user_prompt, video_bytes, mime_type, response_model)

    fake_llm.analyze_video = spy_analyze
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    response = await async_client.post("/api/v1/scenes/1/analyze-video")
    assert response.status_code == 200
    assert captured["video_bytes"] == b"REAL_MOV_BINARY_STREAM"
    assert captured["mime_type"] == "video/quicktime"
    assert scene.video_processing_status == "completed"


@pytest.mark.asyncio
async def test_trigger_video_analysis_storage_missing_fails_without_fake_bytes(
    async_client: AsyncClient, mock_db_session
):
    """Real LLM mode fails cleanly instead of sending SIMULATED_VIDEO_DATA when storage lacks file."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene with missing storage object",
        video_url="https://mock.supabase.co/storage/v1/object/public/scene-videos/scenes/1_missing.mp4",
        video_storage_path="scenes/1_missing.mp4",
        video_processing_status="uploaded",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    response = await async_client.post("/api/v1/scenes/1/analyze-video")
    assert response.status_code == 502
    assert response.json()["error"]["code"] == "video_retrieval_error"
    assert scene.video_processing_status == "failed"


@pytest.mark.asyncio
async def test_trigger_video_analysis_mock_provider_clearly_labelled(
    async_client: AsyncClient, mock_db_session
):
    """MockLLMProvider keeps mock behavior separate and explicitly labelled."""
    from llm import get_llm
    from llm.mock_provider import MockLLMProvider
    from main import app

    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene tested under MockLLMProvider",
        video_url="https://mock.supabase.co/storage/v1/object/public/scene-videos/scenes/1_mock.mp4",
        video_storage_path="scenes/1_mock.mp4",
        video_processing_status="uploaded",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    app.dependency_overrides[get_llm] = lambda: MockLLMProvider()
    response = await async_client.post("/api/v1/scenes/1/analyze-video")
    assert response.status_code == 200
    data = response.json()
    assert "[MOCK PROVIDER]" in data["visual_summary"]
    assert "MockLLMProvider" in data["limitations"]


@pytest.mark.asyncio
async def test_gemini_provider_uses_files_api_for_large_videos():
    """Videos >15 MB route through Gemini Files API upload/poll/cleanup rather than inline Part.from_bytes."""
    from types import SimpleNamespace
    from llm.gemini_provider import GeminiProvider, INLINE_VIDEO_LIMIT_BYTES
    from schemas import VideoAnalysisResult

    provider = GeminiProvider()
    uploaded_calls = {}

    def fake_upload(*, path, config):
        uploaded_calls["path"] = path
        uploaded_calls["exists_during_upload"] = os.path.exists(path)
        uploaded_calls["config"] = config
        with open(path, "rb") as f:
            uploaded_calls["size"] = len(f.read())
        return SimpleNamespace(name="files/vid-123", state=SimpleNamespace(name="PROCESSING"))

    def fake_get(*, name):
        return SimpleNamespace(name=name, state=SimpleNamespace(name="ACTIVE"))

    def fake_delete(*, name):
        uploaded_calls["deleted"] = name
        return SimpleNamespace()

    sample_json = VideoAnalysisResult(
        visual_summary="High-tension hallway walk.",
        dominant_atmosphere="Cool fluorescent lighting",
        character_dynamics=["Protagonist hurries forward"],
        cinematography_observations=["Steadicam follow shot"],
        emotional_valence="Urgency",
        limitations="None",
    ).model_dump_json()

    def fake_generate_content(*, model, contents, config):
        uploaded_calls["contents_first"] = contents[0]
        return SimpleNamespace(
            text=sample_json,
            usage_metadata=SimpleNamespace(prompt_token_count=100, candidates_token_count=50),
        )

    import os
    from unittest.mock import patch

    provider._client = SimpleNamespace(
        files=SimpleNamespace(upload=fake_upload, get=fake_get, delete=fake_delete),
        models=SimpleNamespace(generate_content=fake_generate_content),
    )

    with patch("asyncio.sleep", AsyncMock()):
        large_bytes = b"\x00" * (INLINE_VIDEO_LIMIT_BYTES + 1024)
        parsed, usage = await provider.analyze_video(
            system_prompt="Analyze clip",
            user_prompt="Scene context",
            video_bytes=large_bytes,
            mime_type="video/quicktime",
            response_model=VideoAnalysisResult,
        )

    assert parsed.visual_summary == "High-tension hallway walk."
    assert uploaded_calls["exists_during_upload"] is True
    assert uploaded_calls["size"] == len(large_bytes)
    assert uploaded_calls["config"] == {"mime_type": "video/quicktime"}
    assert uploaded_calls["deleted"] == "files/vid-123"
    assert not os.path.exists(uploaded_calls["path"])


@pytest.mark.asyncio
async def test_simulate_audience_unprocessed_video_fails(async_client: AsyncClient, mock_db_session):
    """Rejects audience simulation if video analysis has not been performed."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Scene with uploaded video but no analysis",
        video_url="https://mock.supabase.co/video.mp4",
        video_processing_status="uploaded",
        video_analysis=None,
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=scene))
    )

    payload = {"persona_ids": [1]}
    response = await async_client.post("/api/v1/scenes/1/simulate-audience", json=payload)
    assert response.status_code == 400
    data = response.json()
    assert data["error"]["code"] == "video_unprocessed"


@pytest.mark.asyncio
async def test_simulate_audience_success(async_client: AsyncClient, mock_db_session):
    """Successfully simulates audience response when video analysis exists."""
    scene = Scene(
        id=1,
        project_id=TEST_USER_ID,
        description="Tense confrontation scene",
        video_url="https://mock.supabase.co/video.mp4",
        video_processing_status="completed",
        video_analysis={"visual_summary": "Intense eye-level standoff between characters."},
    )
    persona = Persona(
        id=1,
        name="Maya Lin",
        film_familiarity="Enthusiast",
        cultural_context="Urban Indie",
    )

    # First query fetches scene; second fetches persona list
    mock_db_session.execute = AsyncMock(
        side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=scene)),
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[persona])))),
        ]
    )

    payload = {"persona_ids": [1]}
    response = await async_client.post("/api/v1/scenes/1/simulate-audience", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["scene_id"] == 1
    assert len(data["results"]) == 1
    pred = data["results"][0]
    assert 1.0 <= pred["empathy_score"] <= 7.0
    assert 1.0 <= pred["perceived_power_score"] <= 7.0
    assert mock_db_session.commit.called


@pytest.mark.asyncio
async def test_get_scene_audience_feedback(async_client: AsyncClient, mock_db_session):
    """Retrieves saved audience feedback predictions for an authorized scene."""
    scene = Scene(id=1, project_id=TEST_USER_ID, description="Scene with existing feedback")
    feedback = [
        AudienceFeedback(
            id=1,
            scene_id=1,
            persona_id=1,
            empathy_score=5.5,
            perceived_power_score=4.0,
            blame_score=2.5,
            emotional_intensity_score=6.0,
            overall_interpretation="High empathetic connection to protagonist.",
        )
    ]
    mock_db_session.execute = AsyncMock(
        side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=scene)),
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=feedback)))),
        ]
    )

    response = await async_client.get("/api/v1/scenes/1/audience-feedback")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 1
    assert data["items"][0]["empathy_score"] == 5.5

