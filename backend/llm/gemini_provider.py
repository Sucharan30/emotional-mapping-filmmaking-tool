"""
llm/gemini_provider.py — Google Gemini implementation of LLMProvider.

Uses the official google-genai SDK.
Handles:
  - Validating output against a Pydantic schema using response_schema.
  - One automatic retry on validation failure with an appended
    correction prompt.
  - Multimodal video analysis using Gemini Files / bytes.
  - Tracking tokens accurately from usage_metadata.
  - Handling rate limits, auth errors, and timeouts safely.

Configuration comes directly from config.py.
"""

from __future__ import annotations

import asyncio
import copy
import logging
import os
import tempfile
import time
from typing import Any, Dict, List, Optional, Set, Tuple, Type

from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import BaseModel, ValidationError

from config import settings
from llm.base import LLMError, LLMProvider, LLMUsage, LLMValidationError, T

logger = logging.getLogger(__name__)

# Gemini inline payload limit is ~20MB; use Gemini Files API above 15MB raw bytes
INLINE_VIDEO_LIMIT_BYTES = 15 * 1024 * 1024
DEFAULT_FALLBACK_FLASH_MODELS = [
    "gemini-3.5-flash",
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
]


def _mime_to_extension(mime_type: str) -> str:
    lower = (mime_type or "").lower()
    if "quicktime" in lower:
        return ".mov"
    if "m4v" in lower:
        return ".m4v"
    return ".mp4"


def _to_gemini_schema(model_or_schema: Any) -> Dict[str, Any]:
    """
    Converts a Pydantic model to a clean, fully inlined OpenAPI 3.0 schema dictionary
    compatible with the google-genai SDK.

    The google-genai SDK's types.Schema rejects '$defs' and '$ref' pointers when validating
    Pydantic schemas. This helper inlines all definitions recursively and converts types
    to uppercase strings expected by Gemini.
    """
    if isinstance(model_or_schema, dict):
        return model_or_schema

    if not hasattr(model_or_schema, "model_json_schema"):
        return model_or_schema

    raw_schema = model_or_schema.model_json_schema()
    defs = raw_schema.pop("$defs", {})

    def _resolve(node: Any) -> Any:
        if isinstance(node, dict):
            # Resolve all $ref occurrences by inlining from defs
            while "$ref" in node:
                ref_key = node.pop("$ref").split("/")[-1]
                if ref_key in defs:
                    target = copy.deepcopy(defs[ref_key])
                    target.pop("$defs", None)
                    node = {**target, **node}
                else:
                    break

            # Strip metadata fields that google-genai Schema rejects
            node.pop("title", None)
            node.pop("$defs", None)
            node.pop("default", None)

            # Uppercase types for Gemini OpenAPI spec
            if "type" in node and isinstance(node["type"], str):
                node["type"] = node["type"].upper()

            # Ensure ARRAY items are properly typed
            if node.get("type") == "ARRAY":
                if "items" not in node or not node["items"]:
                    node["items"] = {"type": "STRING"}
                elif (
                    isinstance(node["items"], dict)
                    and "type" not in node["items"]
                    and "$ref" not in node["items"]
                ):
                    node["items"]["type"] = "STRING"

            # Recurse through all dictionary values
            for k in list(node.keys()):
                node[k] = _resolve(node[k])

            return node
        elif isinstance(node, list):
            return [_resolve(item) for item in node]
        return node

    return _resolve(raw_schema)


class GeminiProvider(LLMProvider):
    """
    Implements LLMProvider using the official google-genai SDK.
    Always produces output matching the provided Pydantic schema.
    """

    def __init__(self) -> None:
        self._model = settings.gemini_model
        self._thinking_budget = settings.thinking_budget
        self._timeout_seconds = settings.llm_timeout_seconds
        self._video_timeout_seconds = settings.video_processing_timeout_seconds
        self._client = genai.Client(
            api_key=settings.gemini_api_key,
            http_options={"timeout": float(self._timeout_seconds)},
        )

    async def generate_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
    ) -> Tuple[T, LLMUsage]:
        """
        Calls Gemini, requesting JSON matching `response_model`.
        If the schema validation fails, retries up to 3 times.
        """
        return await self._call_with_retry(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            response_model=response_model,
            retries_left=3,
        )

    def _mime_to_extension_path(self, mime_type: str) -> str:
        return _mime_to_extension(mime_type)

    async def _upload_and_wait_for_video_file(
        self, video_bytes: bytes, mime_type: str
    ) -> tuple[Any, str]:
        """
        Writes video bytes to a temporary file, uploads via Gemini Files API (`path=...`),
        and polls until state becomes ACTIVE. Returns (remote_file, temp_path).
        """
        suffix = _mime_to_extension(mime_type)
        tmp_fd, tmp_path = tempfile.mkstemp(prefix="em_gemini_", suffix=suffix)
        try:
            with os.fdopen(tmp_fd, "wb") as f:
                f.write(video_bytes)
        except Exception:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise

        try:
            uploaded = await asyncio.to_thread(
                self._client.files.upload,
                path=tmp_path,
                config={"mime_type": mime_type},
            )
            deadline = time.monotonic() + float(self._video_timeout_seconds)
            while True:
                state = getattr(uploaded, "state", None)
                state_name = getattr(state, "name", str(state or "")).upper()
                if state_name == "ACTIVE" or state_name == "":
                    return uploaded, tmp_path
                if state_name == "FAILED":
                    err_info = getattr(uploaded, "error", None)
                    raise LLMError(
                        f"Gemini rejected or failed to process video file: {err_info or 'FAILED'}"
                    )
                if time.monotonic() >= deadline:
                    raise LLMError(
                        "Timed out waiting for Gemini Files API to process the uploaded video."
                    )
                await asyncio.sleep(2)
                uploaded = await asyncio.to_thread(
                    self._client.files.get, name=uploaded.name
                )
        except Exception:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise

    async def _cleanup_gemini_file(
        self, remote_file: Optional[Any], tmp_path: Optional[str]
    ) -> None:
        if remote_file is not None and getattr(remote_file, "name", None):
            try:
                await asyncio.to_thread(
                    self._client.files.delete, name=remote_file.name
                )
            except Exception as cleanup_err:
                logger.debug("Ignoring Gemini remote file delete failure: %s", cleanup_err)
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

    async def analyze_video(
        self,
        system_prompt: str,
        user_prompt: str,
        video_bytes: bytes,
        mime_type: str,
        response_model: Type[T],
    ) -> Tuple[T, LLMUsage]:
        """
        Multimodal video analysis using Google Gemini.
        - Clips <= 15 MB use inline `types.Part.from_bytes`.
        - Larger clips (or inline payload errors) automatically use the Gemini Files API
          with temporary local file upload and ACTIVE-state polling.
        """
        if not video_bytes or video_bytes == b"SIMULATED_VIDEO_DATA":
            raise LLMError(
                "Actual uploaded video bytes are required for Gemini multimodal analysis."
            )

        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            response_schema=_to_gemini_schema(response_model),
            temperature=0.4,
        )

        use_files_api = len(video_bytes) > INLINE_VIDEO_LIMIT_BYTES
        remote_file: Optional[Any] = None
        tmp_path: Optional[str] = None
        tried_models: Set[str] = set()

        try:
            if use_files_api:
                logger.info(
                    "Video size %.2f MB exceeds inline threshold; uploading via Gemini Files API.",
                    len(video_bytes) / (1024 * 1024),
                )
                remote_file, tmp_path = await self._upload_and_wait_for_video_file(
                    video_bytes, mime_type
                )
                contents: List[Any] = [remote_file, user_prompt]
            else:
                if hasattr(types.Part, "from_bytes"):
                    part = types.Part.from_bytes(data=video_bytes, mime_type=mime_type)
                else:
                    part = {"inline_data": {"data": video_bytes, "mime_type": mime_type}}
                contents = [part, user_prompt]

            response = None
            last_exc: Optional[Exception] = None
            for attempt in range(4):
                current_model = self._model
                tried_models.add(current_model)
                try:
                    response = await asyncio.wait_for(
                        asyncio.to_thread(
                            self._client.models.generate_content,
                            model=current_model,
                            contents=contents,
                            config=config,
                        ),
                        timeout=float(self._video_timeout_seconds),
                    )
                    break
                except asyncio.TimeoutError as exc:
                    last_exc = exc
                    logger.error(
                        "Gemini video analysis timed out after %s seconds with model %s",
                        self._video_timeout_seconds,
                        current_model,
                    )
                    next_model = await asyncio.to_thread(
                        self._discover_best_model, tried_models
                    )
                    if next_model and next_model not in tried_models and attempt < 3:
                        self._model = next_model
                        continue
                    raise LLMError(
                        "Video analysis timed out. The video file may be too large or complex."
                    ) from exc
                except APIError as exc:
                    last_exc = exc
                    code = getattr(exc, "code", None)
                    err_str = str(exc).lower()
                    logger.error("Gemini API error during video analysis: %s", exc)

                    # Upgrade to Gemini Files API if inline payload exceeds API limit
                    if (
                        not use_files_api
                        and ("size" in err_str or "too large" in err_str or "payload" in err_str or code == 413)
                    ):
                        logger.warning("Inline video payload rejected for size; switching to Gemini Files API.")
                        use_files_api = True
                        remote_file, tmp_path = await self._upload_and_wait_for_video_file(
                            video_bytes, mime_type
                        )
                        contents = [remote_file, user_prompt]
                        continue

                    if code in (404, 503) or "not_found" in err_str or "unavailable" in err_str:
                        next_model = await asyncio.to_thread(
                            self._discover_best_model, tried_models
                        )
                        if next_model and next_model not in tried_models and attempt < 3:
                            logger.info(
                                "Retrying video analysis with fallback model: %s", next_model
                            )
                            self._model = next_model
                            await asyncio.sleep(1)
                            continue
                        raise LLMError(
                            "The Gemini AI service is temporarily unavailable or under high demand. Please try again shortly."
                        ) from exc

                    if code == 429 or "quota" in err_str or "resource_exhausted" in err_str:
                        raise LLMError("AI rate limit or quota exceeded. Please try again later.") from exc
                    if (
                        code in (401, 403)
                        or "unauthenticated" in err_str
                        or "permission" in err_str
                        or "api key" in err_str
                        or "api_key" in err_str
                    ):
                        raise LLMError("Invalid or unauthorized Gemini API key. Check GEMINI_API_KEY in .env.") from exc
                    if "unsupported" in err_str or "mime" in err_str or "invalid argument" in err_str:
                        raise LLMError("Unsupported or unreadable video format for Gemini analysis.") from exc

                    raise LLMError(
                        f"Video analysis failed: {exc.message if hasattr(exc, 'message') else str(exc)}"
                    ) from exc
                except Exception as exc:
                    if isinstance(exc, (LLMError, LLMValidationError)):
                        raise
                    logger.error("Unexpected error in Gemini video analysis: %s", exc)
                    raise LLMError(
                        "An unexpected error occurred during multimodal video analysis."
                    ) from exc

            if response is None:
                raise LLMError(f"Video analysis failed after retries: {last_exc}")

            raw_text = getattr(response, "text", None)
            if not raw_text or not raw_text.strip():
                raise LLMValidationError("The AI service returned an empty video analysis.")

            usage = LLMUsage(input_tokens=0, output_tokens=0, model=self._model)
            if hasattr(response, "usage_metadata") and response.usage_metadata is not None:
                usage.input_tokens = getattr(response.usage_metadata, "prompt_token_count", 0) or 0
                usage.output_tokens = getattr(response.usage_metadata, "candidates_token_count", 0) or 0

            try:
                parsed = response_model.model_validate_json(raw_text)
                return parsed, usage
            except ValidationError as val_err:
                logger.error("Failed to validate video analysis against schema: %s", val_err)
                raise LLMValidationError(
                    "Video analysis output could not be validated against expected schema."
                ) from val_err
        finally:
            await self._cleanup_gemini_file(remote_file, tmp_path)

    def _discover_best_model(self, tried_models: Optional[Set[str]] = None) -> str:
        """
        Finds the best alternative Gemini Flash model not yet tried.
        First attempts live `models.list()`, falling back to curated active models
        when `models.list()` is unavailable (e.g. HTTP 501 UNIMPLEMENTED on scoped keys).
        """
        tried = tried_models or set()
        try:
            available = []
            for m in self._client.models.list():
                name = m.name.replace("models/", "")
                available.append(name)
            logger.info("Available Gemini models for your API key: %s", available)
            for candidate in available:
                if (
                    "flash" in candidate.lower()
                    and "embed" not in candidate.lower()
                    and candidate not in tried
                ):
                    return candidate
            for candidate in available:
                if candidate not in tried:
                    return candidate
        except Exception as e:
            logger.warning("Could not list Gemini models automatically (%s); using curated fallbacks.", e)

        for fallback in DEFAULT_FALLBACK_FLASH_MODELS:
            if fallback not in tried:
                return fallback
        return self._model

    async def _call_with_retry(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[T],
        retries_left: int,
        tried_models: Optional[Set[str]] = None,
    ) -> Tuple[T, LLMUsage]:
        tried = set(tried_models or set())
        tried.add(self._model)
        config_kwargs = {
            "system_instruction": system_prompt,
            "response_mime_type": "application/json",
            "response_schema": _to_gemini_schema(response_model),
            "temperature": 0.7,
        }

        # Safe optional thinking budget
        if self._thinking_budget > 0 and hasattr(types, "ThinkingConfig"):
            try:
                config_kwargs["thinking_config"] = types.ThinkingConfig(
                    thinking_budget=self._thinking_budget
                )
            except Exception as e:
                logger.warning("ThinkingConfig skipped due to compatibility: %s", e)

        config = types.GenerateContentConfig(**config_kwargs)

        try:
            # Use asyncio.to_thread with synchronous generate_content to eliminate
            # Windows asyncio socket hangs and IOCP half-open stalls
            response = await asyncio.wait_for(
                asyncio.to_thread(
                    self._client.models.generate_content,
                    model=self._model,
                    contents=user_prompt,
                    config=config,
                ),
                timeout=float(self._timeout_seconds),
            )
        except asyncio.TimeoutError:
            logger.warning(
                "Gemini API call timed out after %s seconds with model %s. Retries left: %s",
                self._timeout_seconds,
                self._model,
                retries_left,
            )
            if retries_left > 0:
                discovered = await asyncio.to_thread(self._discover_best_model, tried)
                if discovered and discovered != self._model:
                    self._model = discovered
                    logger.info("Switching to discovered model: %s", self._model)
                await asyncio.sleep(1)
                return await self._call_with_retry(
                    system_prompt,
                    user_prompt,
                    response_model,
                    retries_left - 1,
                    tried,
                )
            raise LLMError("The AI service request timed out. Please try again.")
        except APIError as exc:
            logger.error("Gemini API error: %s (status=%s)", exc, getattr(exc, "code", None))
            err_str = str(exc).lower()
            code = getattr(exc, "code", None)

            # Auto-handle model deprecation / 404 or 503 high demand with fallback discovery
            if code in (404, 503) or "not_found" in err_str or "unavailable" in err_str:
                if retries_left > 0:
                    discovered = await asyncio.to_thread(self._discover_best_model, tried)
                    if discovered and discovered != self._model:
                        self._model = discovered
                        logger.info("Switching to discovered model: %s", self._model)
                    delay = 1
                    logger.warning("Retrying with model %s in %ds...", self._model, delay)
                    await asyncio.sleep(delay)
                    return await self._call_with_retry(
                        system_prompt, user_prompt, response_model, retries_left - 1, tried
                    )
                raise LLMError("The AI service is currently unavailable or high demand. Please try again later.")

            if code == 429 or "quota" in err_str or "resource_exhausted" in err_str:
                raise LLMError("AI rate limit or quota exceeded. Please try again later.")
            if (
                code in (401, 403)
                or "unauthenticated" in err_str
                or "permission" in err_str
                or "api key" in err_str
                or "api_key" in err_str
            ):
                raise LLMError("Invalid or unauthorized Gemini API key. Check GEMINI_API_KEY in .env.")
            raise LLMError("The AI service is currently unavailable.")
        except Exception as exc:
            if isinstance(exc, (LLMError, LLMValidationError)):
                raise
            logger.error("Unexpected error in Gemini generation: %s", exc)
            raise LLMError("An unexpected error occurred while communicating with the AI service.")

        usage = LLMUsage(
            input_tokens=0,
            output_tokens=0,
            model=self._model,
        )

        if hasattr(response, "usage_metadata") and response.usage_metadata is not None:
            usage.input_tokens = getattr(response.usage_metadata, "prompt_token_count", 0) or 0
            usage.output_tokens = getattr(response.usage_metadata, "candidates_token_count", 0) or 0

        raw_text = getattr(response, "text", None)
        if not raw_text or not raw_text.strip():
            if retries_left > 0:
                logger.warning("Empty response from Gemini. Retrying once...")
                return await self._call_with_retry(
                    system_prompt,
                    user_prompt + "\n\nCRITICAL: You must provide a non-empty JSON response conforming to the schema.",
                    response_model,
                    retries_left - 1,
                )
            raise LLMValidationError("The AI provided an empty response.")

        try:
            parsed_instance = response_model.model_validate_json(raw_text)
            return parsed_instance, usage
        except ValidationError as validation_err:
            logger.warning("Gemini output schema validation failed. Retries left: %s", retries_left)
            logger.warning("Raw response was: %s", raw_text)

            if retries_left > 0:
                correction_prompt = (
                    f"{user_prompt}\n\n"
                    f"CRITICAL FIX REQUIRED: Your previous output failed schema validation.\n"
                    f"Validation errors:\n{validation_err}\n\n"
                    f"Correct the JSON and return valid JSON conforming strictly to the requested schema."
                )
                return await self._call_with_retry(
                    system_prompt,
                    correction_prompt,
                    response_model,
                    retries_left - 1,
                )

            raise LLMValidationError(
                "The AI response could not be validated against the expected format. Please try again."
            )
