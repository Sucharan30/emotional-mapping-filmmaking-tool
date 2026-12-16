"""
tests/conftest.py — Test fixtures and configuration.
All tests use mocks/fakes and DO NOT connect to live Supabase or Gemini.
"""

from __future__ import annotations

import io
import os
import uuid
from typing import AsyncGenerator
from unittest.mock import AsyncMock, MagicMock

# Explicit test defaults so tests never depend on local .env presence
os.environ.setdefault("DATABASE_URL", "postgresql+asyncpg://mock:mock@localhost:5432/mock")
os.environ.setdefault("SUPABASE_URL", "https://mock.supabase.co")
os.environ.setdefault("SUPABASE_ANON_KEY", "mock-anon-key")
os.environ.setdefault("GEMINI_API_KEY", "mock-gemini-key")
os.environ.setdefault("AUTH_MODE", "dev")

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from auth.base import AuthUser
from auth.dependencies import get_current_user, get_optional_user
from db import get_db
from llm.base import LLMProvider, LLMUsage
from llm import get_llm
from main import app
from schemas import (
    BudgetFit,
    LLMAudienceSimulationOutput,
    LLMPersonaPredictionItem,
    LLMShotDesignerOutput,
    LLMShotRecommendation,
    ProductionComplexity,
    VideoAnalysisResult,
)
from storage.base import StorageProvider
from storage import get_storage

TEST_USER_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")
OTHER_USER_ID = uuid.UUID("22222222-2222-2222-2222-222222222222")
TEST_USER = AuthUser(id=TEST_USER_ID, email="filmmaker@example.com")
OTHER_USER = AuthUser(id=OTHER_USER_ID, email="intruder@example.com")


class FakeStorageProvider(StorageProvider):
    """In-memory mock storage provider for tests."""

    def __init__(self, should_fail: bool = False):
        self.should_fail = should_fail
        self.files: dict[str, bytes] = {}

    async def upload_file(self, bucket: str, path: str, file_data: bytes | io.BytesIO, content_type: str) -> str:
        if self.should_fail:
            from storage.base import StorageError
            raise StorageError("Mock storage upload failure")
        raw = file_data.getvalue() if isinstance(file_data, io.BytesIO) else file_data
        self.files[f"{bucket}/{path}"] = raw
        return await self.create_signed_url(bucket, path, expires_in=3600)

    async def delete_file(self, bucket: str, path: str) -> None:
        self.files.pop(f"{bucket}/{path}", None)

    def get_public_url(self, bucket: str, path: str) -> str:
        return f"https://mock.supabase.co/storage/v1/object/public/{bucket}/{path}"

    async def download_file(self, bucket: str, path: str) -> bytes:
        if self.should_fail:
            from storage.base import StorageError
            raise StorageError("Mock storage download failure")
        key = f"{bucket}/{path}"
        if key not in self.files:
            from storage.base import StorageError
            raise StorageError(f"File not found in mock storage: {key}")
        return self.files[key]

    async def create_signed_url(self, bucket: str, path: str, expires_in: int = 3600) -> str:
        return f"https://mock.supabase.co/storage/v1/object/sign/{bucket}/{path}?token=mock_signed_token"


class FakeLLMProvider(LLMProvider):
    """Configurable fake LLM provider for unit tests without hitting Gemini."""

    def __init__(
        self,
        output: Any | None = None,
        should_fail: Exception | None = None,
    ):
        self.should_fail = should_fail
        self.call_count = 0
        if output is None:
            self.output = LLMShotDesignerOutput(
                recommendations=[
                    LLMShotRecommendation(
                        rank=1,
                        perspective_name="Intimate High-Angle POV",
                        reasoning="Creates emotional vulnerability while maintaining character identification.",
                        visual_checklist=[
                            "50mm prime lens at T2.0",
                            "Camera positioned 30 degrees above subject eyeline",
                            "Slight slow handheld breathing motion",
                            "Key light diffused from camera left",
                        ],
                        context_caveat="Can feel artificial if the angle is too steep.",
                        production_complexity=ProductionComplexity(
                            level="Low",
                            reason="Requires standard tripod or shoulder rig with no specialized grip."
                        ),
                        budget_fit=BudgetFit(
                            level="good_fit",
                            reason="Easily achieved with standard camera package."
                        ),
                        knowledge_base_ids=[],
                    ),
                    LLMShotRecommendation(
                        rank=2,
                        perspective_name="Objective Wide Tracking",
                        reasoning="Emphasizes spatial isolation within the environment.",
                        visual_checklist=[
                            "24mm wide angle lens",
                            "Waist-level camera tracking parallel to subject",
                            "Deep depth of field at T5.6",
                            "Maintain wide headroom to stress architecture",
                        ],
                        context_caveat="Reduces facial micro-expression readability.",
                        production_complexity=ProductionComplexity(
                            level="Medium",
                            reason="Requires a smooth motorized slider or floor dolly track."
                        ),
                        budget_fit=BudgetFit(
                            level="stretch",
                            reason="Requires a track or stabilizer gimbal on smaller budgets."
                        ),
                        knowledge_base_ids=[],
                    ),
                    LLMShotRecommendation(
                        rank=3,
                        perspective_name="Dutch Angle Medium Close-Up",
                        reasoning="Disorients viewer to reflect protagonist psychological panic.",
                        visual_checklist=[
                            "35mm lens, 12-degree roll tilt clockwise",
                            "Tight chest-up framing",
                            "High contrast rim lighting",
                        ],
                        context_caveat="Overuse can read as melodramatic.",
                        production_complexity=ProductionComplexity(
                            level="Low",
                            reason="Adjust tripod pan/tilt head directly."
                        ),
                        budget_fit=BudgetFit(
                            level="good_fit",
                            reason="No additional gear required."
                        ),
                        knowledge_base_ids=[],
                    ),
                    LLMShotRecommendation(
                        rank=4,
                        perspective_name="Slow Push-In to Extreme Close-Up",
                        reasoning="Gradually ratchets tension by eliminating peripheral escapes.",
                        visual_checklist=[
                            "85mm portrait telephoto lens",
                            "Smooth creeping push-in over 12 seconds",
                            "Focus pull tracking pupil",
                        ],
                        context_caveat="Requires precise focus puller rehearsal.",
                        production_complexity=ProductionComplexity(
                            level="Medium",
                            reason="Requires slider or meticulous dolly move."
                        ),
                        budget_fit=BudgetFit(
                            level="good_fit",
                            reason="Affordable on basic slider gear."
                        ),
                        knowledge_base_ids=[],
                    ),
                ]
            )
        else:
            self.output = output

    async def generate_structured(self, system_prompt, user_prompt, response_model):
        self.call_count += 1
        if self.should_fail:
            raise self.should_fail

        if issubclass(response_model, LLMAudienceSimulationOutput) or response_model is LLMAudienceSimulationOutput:
            return LLMAudienceSimulationOutput(
                predictions=[
                    LLMPersonaPredictionItem(
                        persona_id=1,
                        empathy_score=5.5,
                        perceived_power_score=3.2,
                        blame_score=2.0,
                        emotional_intensity_score=5.8,
                        overall_interpretation="Vulnerable framing evokes strong identification.",
                        reasoning="Low angle shot with intimate lighting promotes high empathy.",
                    )
                ],
                overall_summary="High empathetic alignment across tested personas.",
            ), LLMUsage(input_tokens=150, output_tokens=320, model="mock-gemini")

        return self.output, LLMUsage(input_tokens=150, output_tokens=320, model="mock-gemini")

    async def analyze_video(self, system_prompt, user_prompt, video_bytes, mime_type, response_model):
        self.call_count += 1
        if self.should_fail:
            raise self.should_fail

        return VideoAnalysisResult(
            visual_summary="A dramatic two-character confrontation in an office setting.",
            dominant_atmosphere="Moody chiaroscuro lighting with heavy shadows.",
            character_dynamics=["Character A retreats backward", "Character B advances aggressively"],
            cinematography_observations=["Slow handheld creeping track", "35mm focal length"],
            emotional_valence="High interpersonal tension",
            limitations="Lighting partially obscures facial micro-expressions.",
        ), LLMUsage(input_tokens=500, output_tokens=250, model="mock-video-analyzer")


@pytest.fixture
def fake_llm():
    return FakeLLMProvider()


@pytest.fixture
def fake_storage():
    return FakeStorageProvider()


@pytest.fixture
def mock_db_session():
    """Mock async SQLAlchemy session with deterministic autoincrement ID assignment on add/refresh."""
    session = AsyncMock(spec=AsyncSession)
    session.scalar = AsyncMock(return_value=0)
    session.execute = AsyncMock()
    session.commit = AsyncMock()
    session.rollback = AsyncMock()

    added_objects = []
    next_id = 1

    def _add(obj):
        nonlocal next_id
        added_objects.append(obj)
        if hasattr(obj, "id") and getattr(obj, "id", None) is None:
            mapper_col = getattr(type(obj), "id", None)
            # Only auto-assign integer IDs when column isn't UUID-defaulted
            if mapper_col is not None and type(obj).__tablename__ not in ("projects", "ai_usage"):
                setattr(obj, "id", next_id)
                next_id += 1

    async def _refresh(obj):
        nonlocal next_id
        if hasattr(obj, "id") and getattr(obj, "id", None) is None:
            if type(obj).__tablename__ not in ("projects", "ai_usage"):
                setattr(obj, "id", next_id)
                next_id += 1

    session.add = MagicMock(side_effect=_add)
    session.refresh = AsyncMock(side_effect=_refresh)
    return session


@pytest_asyncio.fixture
async def async_client(mock_db_session, fake_llm, fake_storage) -> AsyncGenerator[AsyncClient, None]:
    """Test client with mock authentication, mock DB, LLM, and Storage dependencies overridden."""
    app.dependency_overrides[get_current_user] = lambda: TEST_USER
    app.dependency_overrides[get_optional_user] = lambda: TEST_USER
    app.dependency_overrides[get_db] = lambda: mock_db_session
    app.dependency_overrides[get_llm] = lambda: fake_llm
    app.dependency_overrides[get_storage] = lambda: fake_storage

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client

    app.dependency_overrides.clear()
