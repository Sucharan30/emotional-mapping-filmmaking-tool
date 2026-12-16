"""
routers/scenes.py — Scenes, Shot Designer, and Audience Lens router.
"""

from __future__ import annotations

import uuid
from typing import List, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from auth import AuthUser, get_optional_user
from db import get_db
from llm import LLMProvider, get_llm
from schemas import (
    AudienceFeedbackResponse,
    AudienceSimulationRequest,
    AudienceSimulationResponse,
    PaginatedScenesResponse,
    SceneAudienceFeedbackListResponse,
    SceneCreate,
    SceneResponse,
    SceneUpdate,
    ShotDesignerRequest,
    ShotDesignerResponse,
    ShotRecommendationResponse,
    VideoAnalysisResult,
    VideoProcessingStatusResponse,
    VideoUploadResponse,
)
from services import audience_lens as audience_service
from services import scenes as scenes_service
from services import shot_designer as ai_service
from services import video_analysis as video_service
from storage import StorageError, StorageProvider, get_storage

router = APIRouter(prefix="/scenes", tags=["scenes"])


# ── Scene CRUD ────────────────────────────────────────────────────────────────

@router.post("", response_model=SceneResponse, status_code=status.HTTP_201_CREATED)
async def create_scene(
    data: SceneCreate,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await scenes_service.create_scene(db, user.id if user else None, data)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "project_not_found", "message": str(e)},
        )


@router.get("", response_model=PaginatedScenesResponse)
async def list_scenes(
    project_id: Optional[uuid.UUID] = Query(None, description="Optional filter by project ID"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists scenes belonging to the workspace projects."""
    items, total = await scenes_service.list_scenes_for_project(
        db, user.id if user else None, project_id, limit, offset
    )
    return PaginatedScenesResponse(items=list(items), total=total, limit=limit, offset=offset)


@router.get("/{scene_id}", response_model=SceneResponse)
async def get_scene(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageProvider = Depends(get_storage),
):
    scene = await scenes_service.get_scene_by_id(db, scene_id, user.id if user else None)
    if not scene:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": "Scene not found."},
        )
    response_obj = SceneResponse.model_validate(scene)
    if scene.video_storage_path or scene.video_url:
        signed_url, err_msg = await video_service.resolve_scene_video_url(scene, storage)
        response_obj.video_url = signed_url
        if err_msg and not response_obj.video_error_message:
            response_obj.video_error_message = err_msg
    return response_obj


@router.patch("/{scene_id}", response_model=SceneResponse)
async def update_scene(
    scene_id: int,
    data: SceneUpdate,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    scene = await scenes_service.update_scene(db, scene_id, user.id if user else None, data)
    if not scene:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": "Scene not found."},
        )
    return scene


@router.delete("/{scene_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_scene(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageProvider = Depends(get_storage),
):
    success = await scenes_service.delete_scene(
        db, scene_id, user.id if user else None, storage=storage
    )
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": "Scene not found."},
        )


# ── Shot Recommendations (Module 1) ───────────────────────────────────────────

@router.get("/{scene_id}/recommendations", response_model=List[ShotRecommendationResponse])
async def get_scene_recommendations(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve existing shot recommendations for a scene."""
    scene = await scenes_service.get_scene_by_id(db, scene_id, user.id if user else None)
    if not scene:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": "Scene not found."},
        )
    return scene.shot_recommendations or []


@router.post("/design-shots", response_model=ShotDesignerResponse)
async def generate_shot_recommendations(
    req: ShotDesignerRequest,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    llm: LLMProvider = Depends(get_llm),
):
    """Calls the LLM to generate 4-5 shot recommendations for the specified scene."""
    try:
        recs = await ai_service.generate_shot_recommendations(
            db, user.id if user else None, req.scene_id, llm
        )
    except ai_service.DailyLimitExceededError as e:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={"code": "daily_limit_exceeded", "message": e.message},
        )
    except ai_service.SceneNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": e.message},
        )
    except ai_service.InsufficientSceneDataError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "insufficient_scene_data", "message": e.message},
        )

    model_used = recs[0].model_name if recs else None

    return ShotDesignerResponse(
        scene_id=req.scene_id,
        recommendations=recs,
        model_used=model_used,
    )


@router.post("/{scene_id}/shot-designer", response_model=ShotDesignerResponse)
async def generate_shot_recommendations_by_path(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    llm: LLMProvider = Depends(get_llm),
):
    """Convenience alias: allows passing scene_id in the URL path."""
    return await generate_shot_recommendations(
        req=ShotDesignerRequest(scene_id=scene_id),
        user=user,
        db=db,
        llm=llm,
    )


# ── Video Ingestion & Analysis (Module 2) ─────────────────────────────────────

@router.post("/{scene_id}/video", response_model=VideoUploadResponse)
async def upload_scene_video(
    scene_id: int,
    file: UploadFile = File(..., description="Video clip in MP4 or MOV format"),
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageProvider = Depends(get_storage),
):
    """
    Uploads a video clip for a scene and stores it in Supabase Storage.
    Validates file format (MP4/MOV) and max size constraint.
    """
    try:
        scene, public_url, storage_path = await video_service.upload_scene_video(
            db=db,
            user_id=user.id if user else None,
            scene_id=scene_id,
            file=file,
            storage=storage,
        )
        return VideoUploadResponse(
            scene_id=scene.id,
            video_url=public_url,
            storage_path=storage_path,
            video_processing_status=scene.video_processing_status,
            message="Video uploaded successfully. Ready for visual analysis.",
        )
    except video_service.VideoValidationError as ve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_video", "message": ve.message},
        )
    except StorageError as se:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "storage_error", "message": se.message},
        )
    except ValueError as val_err:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": str(val_err)},
        )


@router.get("/{scene_id}/video-status", response_model=VideoProcessingStatusResponse)
async def get_video_status(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    storage: StorageProvider = Depends(get_storage),
):
    """Checks video processing status, dynamically refreshes signed URL, and returns analysis results."""
    scene = await scenes_service.get_scene_by_id(db, scene_id, user.id if user else None)
    if not scene:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": "Scene not found."},
        )
    signed_url, sign_err = await video_service.resolve_scene_video_url(scene, storage)
    return VideoProcessingStatusResponse(
        scene_id=scene.id,
        video_url=signed_url,
        status=scene.video_processing_status,
        error_message=sign_err or scene.video_error_message,
        video_analysis=scene.video_analysis,
    )


@router.post("/{scene_id}/analyze-video", response_model=VideoAnalysisResult)
async def trigger_video_analysis(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    llm: LLMProvider = Depends(get_llm),
    storage: StorageProvider = Depends(get_storage),
):
    """
    Triggers multimodal Gemini visual and emotional analysis of the uploaded video.
    Downloads the uploaded video clip from Supabase Storage before invoking the LLM.
    """
    try:
        return await video_service.analyze_scene_video(
            db=db,
            user_id=user.id if user else None,
            scene_id=scene_id,
            llm=llm,
            storage=storage,
        )
    except video_service.SceneVideoNotFoundError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "no_video", "message": e.message},
        )
    except (video_service.VideoStorageRetrievalError, StorageError) as se:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail={"code": "video_retrieval_error", "message": se.message},
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": str(e)},
        )


# ── Audience Simulation (Module 2) ───────────────────────────────────────────

@router.post("/{scene_id}/simulate-audience", response_model=AudienceSimulationResponse)
async def simulate_audience(
    scene_id: int,
    req: AudienceSimulationRequest,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
    llm: LLMProvider = Depends(get_llm),
):
    """
    Simulates audience response across selected personas using actual video analysis.
    """
    try:
        return await audience_service.simulate_audience_response(
            db=db,
            user_id=user.id if user else None,
            scene_id=scene_id,
            persona_ids=req.persona_ids,
            llm=llm,
        )
    except audience_service.UnprocessedVideoError as uve:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "video_unprocessed", "message": uve.message},
        )
    except audience_service.PersonaNotFoundError as pne:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "persona_not_found", "message": pne.message},
        )
    except ValidationError:
        raise
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": str(e)},
        )


@router.get("/{scene_id}/audience-feedback", response_model=SceneAudienceFeedbackListResponse)
async def get_scene_audience_feedback(
    scene_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieves saved audience feedback predictions for a scene."""
    try:
        items, total = await audience_service.get_scene_audience_feedback(
            db=db, user_id=user.id if user else None, scene_id=scene_id
        )
        return SceneAudienceFeedbackListResponse(items=items, total=total)
    except ValidationError:
        raise
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "scene_not_found", "message": str(e)},
        )
