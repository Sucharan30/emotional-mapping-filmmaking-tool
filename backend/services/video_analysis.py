"""
services/video_analysis.py — Video Ingestion and Multimodal Analysis Service.
"""

from __future__ import annotations

import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Optional, Tuple

import httpx
from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from config import settings
from constants import (
    ALLOWED_VIDEO_EXTENSIONS,
    ALLOWED_VIDEO_MIMES,
    FEATURE_AUDIENCE_LENS,
    VIDEO_STATUS_COMPLETED,
    VIDEO_STATUS_FAILED,
    VIDEO_STATUS_PROCESSING,
    VIDEO_STATUS_UPLOADED,
)
from llm.base import LLMError, LLMProvider
from llm.mock_provider import MockLLMProvider
from models import AiUsage, Scene
from prompts.audience_lens import VIDEO_ANALYSIS_SYSTEM_PROMPT
from schemas import VideoAnalysisResult
from services.scenes import get_scene_by_id
from storage.base import StorageError, StorageProvider

logger = logging.getLogger(__name__)


class VideoValidationError(Exception):
    """Raised when an uploaded video violates size or format constraints."""
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class SceneVideoNotFoundError(Exception):
    """Raised when attempting to analyze a scene with no uploaded video."""
    def __init__(self, message: str = "No video has been uploaded for this scene.") -> None:
        super().__init__(message)
        self.message = message


class VideoStorageRetrievalError(Exception):
    """Raised when uploaded video bytes cannot be downloaded from Supabase Storage."""
    def __init__(self, message: str = "Could not retrieve uploaded video from storage.") -> None:
        super().__init__(message)
        self.message = message


def _infer_video_mime_type(path_or_url: Optional[str]) -> str:
    """Infers MIME type from stored path/URL extension."""
    if path_or_url:
        clean_path = path_or_url.split("?")[0].lower()
        if clean_path.endswith(".mov"):
            return "video/quicktime"
        if clean_path.endswith(".m4v"):
            return "video/x-m4v"
    return "video/mp4"


async def upload_scene_video(
    db: AsyncSession,
    user_id: Optional[uuid.UUID],
    scene_id: int,
    file: UploadFile,
    storage: StorageProvider,
) -> Tuple[Scene, str, str]:
    """
    Validates, uploads, and links an actual scene video to the scene record.
    Enforces format, extension, and file size constraints.
    """
    # 1. Fetch Scene & Verify Ownership
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        raise ValueError("Scene not found or access denied.")

    # 2. Validate Extension & Content Type
    filename = file.filename or ""
    _, ext = os.path.splitext(filename.lower())
    if ext not in ALLOWED_VIDEO_EXTENSIONS:
        raise VideoValidationError(
            f"Invalid video extension '{ext}'. Allowed extensions: {', '.join(ALLOWED_VIDEO_EXTENSIONS)}"
        )

    content_type = file.content_type or ""
    if content_type not in ALLOWED_VIDEO_MIMES and not content_type.startswith("video/"):
        raise VideoValidationError(
            f"Invalid MIME type '{content_type}'. Allowed types: {', '.join(ALLOWED_VIDEO_MIMES)}"
        )

    # 3. Read & Validate File Size
    video_bytes = await file.read()
    file_size = len(video_bytes)

    if file_size == 0:
        raise VideoValidationError("Uploaded video file is empty (0 bytes).")

    if file_size > settings.max_video_size_bytes:
        max_mb = settings.max_video_size_mb
        raise VideoValidationError(
            f"Video file size exceeds maximum limit of {max_mb} MB (received {file_size / (1024 * 1024):.1f} MB)."
        )

    # 4. Upload to Private Storage
    bucket = settings.supabase_storage_bucket
    storage_path = f"scenes/{scene.id}_{uuid.uuid4().hex[:8]}{ext}"

    try:
        signed_or_url = await storage.upload_file(
            bucket=bucket,
            path=storage_path,
            file_data=video_bytes,
            content_type=content_type or "video/mp4",
        )
    except StorageError as se:
        logger.error("Storage upload failed for scene %s: %s", scene_id, se)
        raise StorageError(f"Could not store video: {se.message}")

    # 5. Atomically Update Scene Record
    # Keep video_url unset in DB so stale signed URLs are not persisted;
    # fresh short-lived signed URLs are minted dynamically on authorized playback reads.
    old_storage_path = scene.video_storage_path
    scene.video_url = None
    scene.video_storage_path = storage_path
    scene.video_processing_status = VIDEO_STATUS_UPLOADED
    scene.video_error_message = None

    try:
        await db.commit()
        await db.refresh(scene)
    except Exception as exc:
        await db.rollback()
        # Clean up newly uploaded file to avoid orphaned storage object
        try:
            await storage.delete_file(bucket, storage_path)
        except Exception:
            pass
        logger.error("Database commit failed for video upload: %s", exc)
        raise

    # Clean up previous storage file if replacing existing video
    if old_storage_path and old_storage_path != storage_path:
        try:
            await storage.delete_file(bucket, old_storage_path)
        except Exception as e:
            logger.warning("Could not delete prior video file %s: %s", old_storage_path, e)

    return scene, signed_or_url, storage_path


async def resolve_scene_video_url(
    scene: Scene,
    storage: Optional[StorageProvider],
    expires_in: int = 1800,
) -> Tuple[Optional[str], Optional[str]]:
    """
    Generates a fresh short-lived signed URL for private bucket video playback.
    Returns (signed_url, error_message) so missing files are handled explicitly without crashes.
    """
    bucket = settings.supabase_storage_bucket
    if scene.video_storage_path:
        if storage is None:
            return None, "Storage provider is unavailable to sign video playback URL."
        try:
            signed_url = await storage.create_signed_url(
                bucket, scene.video_storage_path, expires_in=expires_in
            )
            return signed_url, None
        except StorageError as se:
            logger.warning(
                "Could not generate signed URL for scene %s (%s): %s",
                scene.id,
                scene.video_storage_path,
                se.message,
            )
            return None, se.message

    # Backward compatibility if legacy scene only has direct video_url without storage path
    if scene.video_url:
        marker = f"/object/public/{bucket}/"
        if marker in scene.video_url and storage is not None:
            derived_path = scene.video_url.split(marker, 1)[1].split("?", 1)[0]
            try:
                signed_url = await storage.create_signed_url(
                    bucket, derived_path, expires_in=expires_in
                )
                return signed_url, None
            except StorageError as se:
                return None, se.message
        return scene.video_url, None

    return None, None


async def _retrieve_video_bytes_from_storage(
    scene: Scene,
    storage: Optional[StorageProvider],
) -> bytes:
    """Downloads actual uploaded video bytes from Supabase Storage."""
    bucket = settings.supabase_storage_bucket

    if scene.video_storage_path:
        if storage is None:
            raise VideoStorageRetrievalError(
                "Storage provider is not available to download the uploaded video."
            )
        return await storage.download_file(bucket, scene.video_storage_path)

    # Legacy fallback if only video_url exists without video_storage_path
    if scene.video_url:
        marker = f"/object/public/{bucket}/"
        if marker in scene.video_url and storage is not None:
            derived_path = scene.video_url.split(marker, 1)[1].split("?", 1)[0]
            return await storage.download_file(bucket, derived_path)

        if scene.video_url.startswith(settings.supabase_url):
            try:
                async with httpx.AsyncClient(timeout=float(settings.video_processing_timeout_seconds)) as client:
                    resp = await client.get(scene.video_url)
                    resp.raise_for_status()
                    if not resp.content:
                        raise VideoStorageRetrievalError("Downloaded video content from Supabase URL is empty.")
                    return resp.content
            except Exception as exc:
                raise VideoStorageRetrievalError(f"Failed to download video from Supabase URL: {exc}") from exc

    raise VideoStorageRetrievalError("Scene has no valid video storage path or downloadable Supabase URL.")


async def analyze_scene_video(
    db: AsyncSession,
    user_id: Optional[uuid.UUID],
    scene_id: int,
    llm: LLMProvider,
    storage: Optional[StorageProvider] = None,
    video_bytes: Optional[bytes] = None,
    mime_type: Optional[str] = None,
) -> VideoAnalysisResult:
    """
    Runs multimodal video analysis for a scene.
    - When using real Gemini (or non-mock LLM), downloads the actual uploaded video bytes
      from Supabase Storage and sends them to Gemini. Never uses fake placeholder bytes.
    - When LLM_PROVIDER=mock (MockLLMProvider), clearly separates mock fallback behavior.
    Updates processing state from 'uploaded' -> 'processing' -> 'completed'/'failed'.
    """
    scene = await get_scene_by_id(db, scene_id, user_id)
    if not scene:
        raise ValueError("Scene not found or access denied.")

    if not scene.video_storage_path and not scene.video_url and not video_bytes:
        raise SceneVideoNotFoundError()

    is_mock_llm = isinstance(llm, MockLLMProvider)
    resolved_mime = mime_type or _infer_video_mime_type(scene.video_storage_path or scene.video_url)

    # Transition to processing state
    scene.video_processing_status = VIDEO_STATUS_PROCESSING
    scene.video_error_message = None
    await db.commit()

    # Resolve actual video bytes
    if video_bytes is not None:
        content_bytes = video_bytes
    elif is_mock_llm:
        # Mock mode (LLM_PROVIDER=mock): retrieve if stored, otherwise keep mock isolated without SIMULATED_VIDEO_DATA
        try:
            content_bytes = (
                await _retrieve_video_bytes_from_storage(scene, storage)
                if storage is not None and (scene.video_storage_path or scene.video_url)
                else b""
            )
        except Exception as mock_dl_err:
            logger.info(
                "MockLLMProvider active for scene %s (skipping storage download: %s)",
                scene_id,
                mock_dl_err,
            )
            content_bytes = b""
    else:
        # Real Gemini / live provider: MUST retrieve genuine video bytes from storage
        try:
            content_bytes = await _retrieve_video_bytes_from_storage(scene, storage)
            if not content_bytes:
                raise VideoStorageRetrievalError("Downloaded video file is empty (0 bytes).")
        except (StorageError, VideoStorageRetrievalError) as dl_exc:
            err_msg = getattr(dl_exc, "message", str(dl_exc))
            scene.video_processing_status = VIDEO_STATUS_FAILED
            scene.video_error_message = err_msg
            await db.commit()
            logger.error("Video retrieval failed for scene %s: %s", scene_id, err_msg)
            raise VideoStorageRetrievalError(err_msg) from dl_exc

    user_prompt = f"""SCENE NARRATIVE CONTEXT:
- Description: {scene.description}
- Stated Target Emotion: {scene.target_emotion or 'Neutral / Open'}
- Focal Character: {scene.character_focus or 'Neutral Observer'}
- Production Budget: {scene.production_budget}
- Budget Notes: {scene.budget_notes or 'None'}

TASK:
Analyze the visible actions, cinematography, character interaction dynamics, and emotional atmosphere of this video clip.
"""

    try:
        analysis_result, usage = await llm.analyze_video(
            system_prompt=VIDEO_ANALYSIS_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            video_bytes=content_bytes,
            mime_type=resolved_mime,
            response_model=VideoAnalysisResult,
        )

        scene.video_analysis = analysis_result.model_dump()
        scene.video_processing_status = VIDEO_STATUS_COMPLETED
        scene.video_error_message = None

        # Log AI Usage
        usage_log = AiUsage(
            user_id=user_id,
            feature=FEATURE_AUDIENCE_LENS,
            model_name=usage.model,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            created_at=datetime.now(timezone.utc),
        )
        db.add(usage_log)
        await db.commit()
        await db.refresh(scene)

        return analysis_result

    except Exception as exc:
        scene.video_processing_status = VIDEO_STATUS_FAILED
        scene.video_error_message = getattr(exc, "message", str(exc))
        await db.commit()
        logger.error("Video analysis failed for scene %s: %s", scene_id, exc)
        if isinstance(exc, LLMError):
            raise
        raise LLMError(f"Video analysis failed: {exc}")

