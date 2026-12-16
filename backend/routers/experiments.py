"""
routers/experiments.py — Psychology Experiments and Empirical Analysis router (Auth-free compatible).
"""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from auth import AuthUser, get_optional_user
from db import get_db
from schemas import (
    ExperimentCreate,
    ExperimentListResponse,
    ExperimentResponseOut,
    ExperimentResultsResponse,
    ExperimentSceneLinkRequest,
    ExperimentSceneResponse,
    ExperimentUpdate,
)
from services import experiments as exp_service
from services import statistics as stats_service

router = APIRouter(prefix="/experiments", tags=["experiments"])


@router.post("", response_model=ExperimentResponseOut, status_code=status.HTTP_201_CREATED)
async def create_experiment(
    data: ExperimentCreate,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Creates a new psychology experiment under a project."""
    try:
        return await exp_service.create_experiment(db, user.id if user else None, data)
    except exp_service.RealUserRequiredError as rue:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"code": "real_user_required", "message": rue.message},
        )
    except ValidationError:
        raise
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "project_not_found", "message": str(e)},
        )


@router.get("", response_model=ExperimentListResponse)
async def list_experiments(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists all experiments belonging to the active workspace / filmmaker projects."""
    items, total = await exp_service.get_experiments_for_user(
        db, user.id if user else None, limit, offset
    )
    return ExperimentListResponse(
        items=[ExperimentResponseOut.model_validate(e) for e in items], total=total
    )


@router.get("/{experiment_id}", response_model=ExperimentResponseOut)
async def get_experiment(
    experiment_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieves an experiment with its linked scene variants."""
    experiment = await exp_service.get_experiment_by_id(
        db, experiment_id, user.id if user else None
    )
    if not experiment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "experiment_not_found", "message": "Experiment not found."},
        )
    return experiment


@router.patch("/{experiment_id}", response_model=ExperimentResponseOut)
async def update_experiment(
    experiment_id: int,
    data: ExperimentUpdate,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Updates experiment metadata or lifecycle status (draft, active, closed)."""
    experiment = await exp_service.update_experiment(
        db, experiment_id, user.id if user else None, data
    )
    if not experiment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "experiment_not_found", "message": "Experiment not found."},
        )
    return experiment


@router.post("/{experiment_id}/scenes", response_model=ExperimentSceneResponse, status_code=status.HTTP_201_CREATED)
async def link_scene_variant(
    experiment_id: int,
    data: ExperimentSceneLinkRequest,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Links a scene variation (e.g. Variant A or B) to an experiment."""
    try:
        return await exp_service.link_scene_variant(
            db=db,
            experiment_id=experiment_id,
            user_id=user.id if user else None,
            scene_id=data.scene_id,
            variant_label=data.variant_label,
            notes=data.notes,
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_variant", "message": str(e)},
        )


@router.delete("/{experiment_id}/scenes/{scene_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unlink_scene_variant(
    experiment_id: int,
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Removes a scene variant from an experiment."""
    success = await exp_service.unlink_scene_variant(
        db, experiment_id=experiment_id, user_id=user.id if user else None, scene_id=scene_id
    )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "variant_not_found", "message": "Scene variant not found in experiment."},
        )


@router.get("/{experiment_id}/results", response_model=ExperimentResultsResponse)
async def get_experiment_results(
    experiment_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves full statistical analysis comparing human participant responses
    against AI Persona predictions across scene variants.
    """
    try:
        return await stats_service.compute_experiment_results(
            db=db, experiment_id=experiment_id, user_id=user.id if user else None
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "experiment_not_found", "message": str(e)},
        )
