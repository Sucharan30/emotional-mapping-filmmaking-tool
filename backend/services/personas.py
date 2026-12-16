"""
services/personas.py — Persona retrieval and management service.
"""

from __future__ import annotations

from datetime import datetime, timezone
import logging
from typing import Optional, Sequence

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from models import Persona
from schemas import PersonaCreate

logger = logging.getLogger(__name__)


async def list_personas(
    db: AsyncSession, limit: int = 50, offset: int = 0
) -> tuple[Sequence[Persona], int]:
    """Retrieves all available audience personas."""
    count_query = select(func.count(Persona.id))
    total = await db.scalar(count_query) or 0

    query = (
        select(Persona)
        .order_by(Persona.id.asc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(query)
    personas = result.scalars().all()

    # If database has no personas, automatically seed default non-stereotypical personas
    if total == 0:
        personas = await seed_default_personas(db)
        total = len(personas)

    return personas, total


async def get_persona_by_id(db: AsyncSession, persona_id: int) -> Optional[Persona]:
    """Retrieves a single persona by integer ID."""
    query = select(Persona).where(Persona.id == persona_id)
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def create_persona(db: AsyncSession, data: PersonaCreate) -> Persona:
    """Creates a customized audience persona persisted in PostgreSQL."""
    persona = Persona(
        name=data.name.strip(),
        age_range=data.age_range.strip() if data.age_range else None,
        region=data.region.strip() if data.region else None,
        language=data.language.strip() if data.language else None,
        cultural_context=data.cultural_context.strip() if data.cultural_context else None,
        film_familiarity=data.film_familiarity.strip() if data.film_familiarity else None,
        description=data.description.strip() if data.description else None,
        created_at=datetime.now(timezone.utc),
    )
    db.add(persona)
    await db.commit()
    await db.refresh(persona)
    return persona


async def seed_default_personas(db: AsyncSession) -> list[Persona]:
    """Seeds default diverse audience personas if none exist in the database."""
    defaults = [
        Persona(
            name="Maya Lin",
            age_range="22-28",
            region="North America (Urban)",
            language="English",
            cultural_context="Contemporary independent cinema viewer; attends film festivals; values character nuance and subtext.",
            film_familiarity="Enthusiast",
            description="Attuned to visual composition, camera movement intentionality, and subtle performance cues.",
        ),
        Persona(
            name="David O'Connor",
            age_range="35-45",
            region="Western Europe",
            language="English",
            cultural_context="Mainstream drama and thriller viewer; values clear narrative pacing and emotional catharsis.",
            film_familiarity="Regular",
            description="Focuses primarily on character motivations, moral dilemmas, and storyline coherence.",
        ),
        Persona(
            name="Priya Sharma",
            age_range="28-34",
            region="South Asia (Metropolitan)",
            language="Hindi, English",
            cultural_context="Multilingual consumer of global cinema and Indian narrative cinema; sensitive to family power dynamics.",
            film_familiarity="Regular",
            description="Deeply receptive to interpersonal empathy, emotional vulnerability, and hierarchical tension.",
        ),
        Persona(
            name="Carlos Mendez",
            age_range="50-60",
            region="Latin America",
            language="Spanish, English",
            cultural_context="Appreciates classical cinema and character-driven historical narratives; values emotional authenticity.",
            film_familiarity="Casual",
            description="Reacts strongly to body language, perceived authority, and moral accountability.",
        ),
        Persona(
            name="Aiko Tanaka",
            age_range="19-24",
            region="East Asia",
            language="Japanese, English",
            cultural_context="Digital-native visual consumer; deeply engaged with visual atmosphere and mood-driven media.",
            film_familiarity="Enthusiast",
            description="Particularly perceptive of claustrophobic framing, sound-visual synchrony, and unspoken tension.",
        ),
    ]
    for p in defaults:
        db.add(p)
    try:
        await db.commit()
        for p in defaults:
            await db.refresh(p)
        return defaults
    except Exception as e:
        await db.rollback()
        logger.warning("Could not auto-seed default personas: %s", e)
        return []

