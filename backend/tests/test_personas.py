"""
tests/test_personas.py — Automated Unit Tests for Audience Personas Subsystem.
"""

from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock

import pytest
from httpx import AsyncClient

from models import Persona


@pytest.mark.asyncio
async def test_list_personas_returns_items(async_client: AsyncClient, mock_db_session):
    """Lists audience personas with pagination."""
    personas = [
        Persona(id=1, name="Maya Lin", film_familiarity="Enthusiast", cultural_context="Urban Indie"),
        Persona(id=2, name="David O'Connor", film_familiarity="Regular", cultural_context="Mainstream Drama"),
    ]
    mock_db_session.scalar = AsyncMock(return_value=2)
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=personas))))
    )

    response = await async_client.get("/api/v1/personas")
    assert response.status_code == 200
    data = response.json()
    assert data["total"] == 2
    assert len(data["items"]) == 2
    assert data["items"][0]["name"] == "Maya Lin"


@pytest.mark.asyncio
async def test_get_persona_by_id(async_client: AsyncClient, mock_db_session):
    """Retrieves single persona by integer ID."""
    persona = Persona(
        id=1,
        name="Maya Lin",
        age_range="22-28",
        region="North America",
        film_familiarity="Enthusiast",
    )
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=persona))
    )

    response = await async_client.get("/api/v1/personas/1")
    assert response.status_code == 200
    data = response.json()
    assert data["id"] == 1
    assert data["name"] == "Maya Lin"


@pytest.mark.asyncio
async def test_get_persona_not_found(async_client: AsyncClient, mock_db_session):
    """Returns 404 when persona ID does not exist."""
    mock_db_session.execute = AsyncMock(
        return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None))
    )

    response = await async_client.get("/api/v1/personas/999")
    assert response.status_code == 404
    data = response.json()
    assert data["error"]["code"] == "persona_not_found"


@pytest.mark.asyncio
async def test_create_custom_persona(async_client: AsyncClient, mock_db_session):
    """Creates a customized audience persona and persists it."""
    from datetime import datetime, timezone

    async def _fake_refresh(obj):
        if isinstance(obj, Persona):
            obj.id = 6
            if getattr(obj, "created_at", None) is None:
                obj.created_at = datetime.now(timezone.utc)

    mock_db_session.refresh = AsyncMock(side_effect=_fake_refresh)

    payload = {
        "name": "Festival Programmer (South Asia)",
        "age_range": "28-40",
        "region": "India",
        "language": "Hindi, English",
        "cultural_context": "Independent arthouse jury member",
        "film_familiarity": "Enthusiast",
        "description": "Attentive to pacing, silence, and power reversals.",
    }
    response = await async_client.post("/api/v1/personas", json=payload)
    assert response.status_code == 201
    data = response.json()
    assert data["id"] == 6
    assert data["name"] == "Festival Programmer (South Asia)"
    assert mock_db_session.commit.called

