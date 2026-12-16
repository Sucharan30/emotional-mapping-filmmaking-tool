"""
services/projects.py — Project lifecycle management (Auth-free local mode & future auth compatible).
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
    Experiment,
    ExperimentResponse,
    ExperimentScene,
    Project,
    Scene,
    ShotRecommendation,
)
from schemas import ProjectCreate, ProjectUpdate
from storage.base import StorageProvider

logger = logging.getLogger(__name__)


async def create_project(
    db: AsyncSession, user_id: Optional[uuid.UUID], data: ProjectCreate
) -> Project:
    now = datetime.now(timezone.utc)
    # Never write a fake DEV_USER UUID; use NULL when auth is disabled.
    db_user_id = user_id if (user_id and settings.auth_mode == "supabase") else None
    project = Project(
        user_id=db_user_id,
        name=data.name,
        type=data.type,
        description=data.description,
        created_at=now,
        updated_at=now,
    )
    db.add(project)
    try:
        await db.commit()
    except Exception as exc:
        if "projects_user_id_fkey" in str(exc):
            await db.rollback()
            project.user_id = None
            db.add(project)
            await db.commit()
        else:
            await db.rollback()
            raise
    await db.refresh(project)
    return project


async def get_projects_for_user(
    db: AsyncSession, user_id: Optional[uuid.UUID], limit: int = 50, offset: int = 0
) -> tuple[Sequence[Project], int]:
    owner_filter = (
        or_(Project.user_id == user_id, Project.user_id.is_(None))
        if user_id is not None
        else True
    )

    count_query = select(func.count(Project.id))
    if owner_filter is not True:
        count_query = count_query.where(owner_filter)
    total = await db.scalar(count_query) or 0

    query = select(Project)
    if owner_filter is not True:
        query = query.where(owner_filter)
    query = (
        query.options(selectinload(Project.scenes))
        .order_by(Project.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(query)
    return result.scalars().all(), total


async def get_project_by_id(
    db: AsyncSession, project_id: uuid.UUID, user_id: Optional[uuid.UUID]
) -> Optional[Project]:
    query = select(Project).where(Project.id == project_id)
    if user_id is not None:
        query = query.where(or_(Project.user_id == user_id, Project.user_id.is_(None)))
    query = query.options(selectinload(Project.scenes))
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def update_project(
    db: AsyncSession, project_id: uuid.UUID, user_id: Optional[uuid.UUID], data: ProjectUpdate
) -> Optional[Project]:
    project = await get_project_by_id(db, project_id, user_id)
    if not project:
        return None

    update_data = data.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(project, key, value)
    project.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(project)
    return project


async def delete_project(
    db: AsyncSession,
    project_id: uuid.UUID,
    user_id: Optional[uuid.UUID],
    storage: Optional[StorageProvider] = None,
) -> bool:
    project = await get_project_by_id(db, project_id, user_id)
    if not project:
        return False

    scene_ids = [s.id for s in (project.scenes or [])]
    storage_paths = [s.video_storage_path for s in (project.scenes or []) if s.video_storage_path]

    # Clean up dependent rows safely even when Supabase FKs were created as NO ACTION
    if scene_ids:
        try:
            async with db.begin_nested():
                await db.execute(
                    delete(ExperimentScene).where(ExperimentScene.scene_id.in_(scene_ids))
                )
        except SQLAlchemyError:
            pass
        await db.execute(delete(ExperimentResponse).where(ExperimentResponse.scene_id.in_(scene_ids)))
        await db.execute(delete(AudienceFeedback).where(AudienceFeedback.scene_id.in_(scene_ids)))
        await db.execute(delete(ShotRecommendation).where(ShotRecommendation.scene_id.in_(scene_ids)))
        await db.execute(delete(Scene).where(Scene.id.in_(scene_ids)))

    try:
        async with db.begin_nested():
            await db.execute(delete(Experiment).where(Experiment.project_id == project_id))
    except SQLAlchemyError:
        pass

    result = await db.execute(delete(Project).where(Project.id == project_id))
    await db.commit()

    if storage and storage_paths:
        bucket = settings.supabase_storage_bucket
        for path in storage_paths:
            try:
                await storage.delete_file(bucket, path)
            except Exception as exc:
                logger.warning("Could not remove stored video %s during project delete: %s", path, exc)

    return result.rowcount > 0
