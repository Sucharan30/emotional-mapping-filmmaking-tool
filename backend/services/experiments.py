"""
services/experiments.py — Psychology Experiment Lifecycle and Variant Management (Auth-free compatible).
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Optional, Sequence

from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import set_committed_value

from models import Experiment, ExperimentScene, Project, Scene
from schemas import ExperimentCreate, ExperimentUpdate

logger = logging.getLogger(__name__)


class RealUserRequiredError(Exception):
    """Raised if DB FK rejects a provided non-null user_id absent in auth.users."""

    def __init__(
        self,
        message: str = "Provided user_id does not exist in Supabase auth.users.",
    ) -> None:
        super().__init__(message)
        self.message = message


def _generate_public_code() -> str:
    """Generates an alphanumeric public participation code, e.g. 'EXP-8F42A1'."""
    return f"EXP-{uuid.uuid4().hex[:6].upper()}"


async def create_experiment(
    db: AsyncSession, user_id: Optional[uuid.UUID], data: ExperimentCreate
) -> Experiment:
    """Creates a new psychology experiment under a project without requiring auth."""
    proj_query = select(Project).where(Project.id == data.project_id)
    if user_id is not None:
        proj_query = proj_query.where(
            or_(Project.user_id == user_id, Project.user_id.is_(None))
        )
    proj_res = await db.execute(proj_query)
    if not proj_res.scalar_one_or_none():
        raise ValueError("Project not found or access denied.")

    public_code = _generate_public_code()
    now = datetime.now(timezone.utc)

    experiment = Experiment(
        user_id=user_id,
        project_id=data.project_id,
        title=data.title,
        description=data.description,
        hypothesis=data.hypothesis,
        status="draft",
        public_code=public_code,
        created_at=now,
        updated_at=now,
    )
    db.add(experiment)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        err_msg = str(exc)
        if "experiments_user_id_fkey" in err_msg or "auth.users" in err_msg:
            raise RealUserRequiredError() from exc
        raise
    await db.refresh(experiment)
    return experiment


async def get_experiments_for_user(
    db: AsyncSession, user_id: Optional[uuid.UUID], limit: int = 50, offset: int = 0
) -> tuple[Sequence[Experiment], int]:
    """Lists experiments in workspace (or scoped to user_id when authenticated)."""
    base_cond = select(Experiment).join(Project, Experiment.project_id == Project.id)
    count_query = select(func.count(Experiment.id)).join(Project, Experiment.project_id == Project.id)

    if user_id is not None:
        owner_cond = or_(Project.user_id == user_id, Project.user_id.is_(None))
        base_cond = base_cond.where(owner_cond)
        count_query = count_query.where(owner_cond)

    total = await db.scalar(count_query) or 0

    query = (
        base_cond
        .options(
            selectinload(Experiment.experiment_scenes)
            .selectinload(ExperimentScene.scene)
            .selectinload(Scene.shot_recommendations)
        )
        .order_by(Experiment.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    result = await db.execute(query)
    return result.scalars().all(), total


async def get_experiment_by_id(
    db: AsyncSession, experiment_id: int, user_id: Optional[uuid.UUID]
) -> Optional[Experiment]:
    """Retrieves single experiment with linked scenes."""
    query = (
        select(Experiment)
        .join(Project, Experiment.project_id == Project.id)
        .where(Experiment.id == experiment_id)
    )
    if user_id is not None:
        query = query.where(or_(Project.user_id == user_id, Project.user_id.is_(None)))
    query = query.options(
        selectinload(Experiment.experiment_scenes)
        .selectinload(ExperimentScene.scene)
        .selectinload(Scene.shot_recommendations)
    )
    result = await db.execute(query)
    return result.scalar_one_or_none()


async def update_experiment(
    db: AsyncSession, experiment_id: int, user_id: Optional[uuid.UUID], data: ExperimentUpdate
) -> Optional[Experiment]:
    """Updates experiment metadata or lifecycle status (draft, active, closed)."""
    experiment = await get_experiment_by_id(db, experiment_id, user_id)
    if not experiment:
        return None

    update_dict = data.model_dump(exclude_unset=True)
    for k, v in update_dict.items():
        setattr(experiment, k, v)
    experiment.updated_at = datetime.now(timezone.utc)

    await db.commit()
    await db.refresh(experiment)
    return experiment


async def link_scene_variant(
    db: AsyncSession,
    experiment_id: int,
    user_id: Optional[uuid.UUID],
    scene_id: int,
    variant_label: str,
    notes: Optional[str] = None,
) -> ExperimentScene:
    """Links a scene variation (e.g. Variant A or B) to an experiment."""
    experiment = await get_experiment_by_id(db, experiment_id, user_id)
    if not experiment:
        raise ValueError("Experiment not found or access denied.")

    scene_query = (
        select(Scene)
        .options(selectinload(Scene.shot_recommendations))
        .join(Project, Scene.project_id == Project.id)
        .where(Scene.id == scene_id)
    )
    if user_id is not None:
        scene_query = scene_query.where(or_(Project.user_id == user_id, Project.user_id.is_(None)))
    scene_res = await db.execute(scene_query)
    scene = scene_res.scalar_one_or_none()
    if not scene:
        raise ValueError("Scene not found or does not belong to accessible project.")

    existing_link = await db.execute(
        select(ExperimentScene).where(
            ExperimentScene.experiment_id == experiment_id,
            or_(
                ExperimentScene.scene_id == scene_id,
                ExperimentScene.variant_label == variant_label.strip().upper(),
            ),
        )
    )
    if existing_link.scalar_one_or_none():
        raise ValueError(
            f"A variant with label '{variant_label}' or scene ID {scene_id} is already linked to this experiment."
        )

    link = ExperimentScene(
        experiment_id=experiment_id,
        scene_id=scene_id,
        variant_label=variant_label.strip().upper(),
        notes=notes,
        created_at=datetime.now(timezone.utc),
    )
    db.add(link)
    await db.commit()
    await db.refresh(link)
    set_committed_value(link, "scene", scene)
    return link


async def unlink_scene_variant(
    db: AsyncSession, experiment_id: int, user_id: Optional[uuid.UUID], scene_id: int
) -> bool:
    """Removes a scene variant from an experiment."""
    experiment = await get_experiment_by_id(db, experiment_id, user_id)
    if not experiment:
        return False

    del_stmt = delete(ExperimentScene).where(
        ExperimentScene.experiment_id == experiment_id,
        ExperimentScene.scene_id == scene_id,
    )
    result = await db.execute(del_stmt)
    await db.commit()
    return result.rowcount > 0
