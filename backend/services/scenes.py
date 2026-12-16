"""
services/scenes.py — Scene lifecycle management (Auth-free local mode & future auth compatible).
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Sequence

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from config import settings
from models import (
    AudienceFeedback,
    ExperimentResponse,
    ExperimentScene,
    Project,
    Scene,
    ShotRecommendation,
)
from schemas import SceneCreate, SceneUpdate
from storage.base import StorageProvider

logger = logging.getLogger(__name__)


async def create_scene(
    db: AsyncSession, user_id: Optional[uuid.UUID], data: SceneCreate
) -> Scene:
    """Creates a scene under the target project (checking ownership when user_id is present)."""
    project_query = select(Project).where(Project.id == data.project_id)
    if user_id is not None:
        project_query = project_query.where(
            or_(Project.user_id == user_id, Project.user_id.is_(None))
        )
    project_result = await db.execute(project_query)
    if project_result.scalar_one_or_none() is None:
        raise ValueError("Project not found or access denied")

    scene = Scene(
        project_id=data.project_id,
        description=data.description,
        target_emotion=data.target_emotion,
        character_focus=data.character_focus,
        production_budget=data.production_budget,
        budget_notes=data.budget_notes,
        created_at=datetime.now(timezone.utc),
    )
    db.add(scene)
    await db.commit()
    await db.refresh(scene)
    return scene


async def list_scenes_for_project(
    db: AsyncSession,
    user_id: Optional[uuid.UUID],
    project_id: Optional[uuid.UUID] = None,
    limit: int = 50,
    offset: int = 0,
) -> tuple[Sequence[Scene], int]:
    """Retrieves scenes belonging to workspace projects, optionally filtered by project_id."""
    base_cond = select(Scene).join(Project, Scene.project_id == Project.id)
    count_query = select(func.count(Scene.id)).join(Project, Scene.project_id == Project.id)

    if user_id is not None:
        owner_cond = or_(Project.user_id == user_id, Project.user_id.is_(None))
        base_cond = base_cond.where(owner_cond)
        count_query = count_query.where(owner_cond)

    if project_id:
        base_cond = base_cond.where(Scene.project_id == project_id)
        count_query = count_query.where(Scene.project_id == project_id)

    total = await db.scalar(count_query) or 0

    query = (
        base_cond
        .options(selectinload(Scene.shot_recommendations))
        .order_by(Scene.created_at.asc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(query)
    return result.scalars().all(), total


async def get_scene_by_id(
    db: AsyncSession, scene_id: int, user_id: Optional[uuid.UUID]
) -> Optional[Scene]:
    """Retrieves a scene, enforcing project ownership when user_id is set."""
    query = select(Scene).join(Project, Scene.project_id == Project.id).where(Scene.id == scene_id)
    if user_id is not None:
        query = query.where(or_(Project.user_id == user_id, Project.user_id.is_(None)))
    query = query.options(
        selectinload(Scene.shot_recommendations),
        selectinload(Scene.audience_feedback),
    )
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def update_scene(
    db: AsyncSession, scene_id: int, user_id: Optional[uuid.UUID], data: SceneUpdate
) -> Optional[Scene]:
    """Updates a scene if accessible."""
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        return None

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(scene, key, value)

    await db.commit()
    await db.refresh(scene)
    return scene


async def delete_scene(
    db: AsyncSession,
    scene_id: int,
    user_id: Optional[uuid.UUID],
    storage: Optional[StorageProvider] = None,
) -> bool:
    """Deletes a scene, its dependent records, and its private storage video if present."""
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        return False

    storage_path = scene.video_storage_path

    # Clean up dependent rows safely even when existing Supabase FKs have NO ACTION
    try:
        async with db.begin_nested():
            await db.execute(delete(ExperimentScene).where(ExperimentScene.scene_id == scene.id))
    except SQLAlchemyError:
        pass
    await db.execute(delete(ExperimentResponse).where(ExperimentResponse.scene_id == scene.id))
    await db.execute(delete(AudienceFeedback).where(AudienceFeedback.scene_id == scene.id))
    await db.execute(delete(ShotRecommendation).where(ShotRecommendation.scene_id == scene.id))

    result = await db.execute(delete(Scene).where(Scene.id == scene.id))
    await db.commit()

    if storage and storage_path:
        try:
            await storage.delete_file(settings.supabase_storage_bucket, storage_path)
        except Exception as exc:
            logger.warning("Could not delete stored video %s on scene removal: %s", storage_path, exc)

    return result.rowcount > 0
