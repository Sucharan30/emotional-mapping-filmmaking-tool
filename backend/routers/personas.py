"""
routers/personas.py — Audience Personas router.
"""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from auth import AuthUser, get_optional_user
from db import get_db
from schemas import PersonaCreate, PersonaListResponse, PersonaResponse
from services import personas as persona_service

router = APIRouter(prefix="/personas", tags=["personas"])


@router.get("", response_model=PersonaListResponse)
async def list_personas(
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists all available audience personas for simulation."""
    items, total = await persona_service.list_personas(db, limit=limit, offset=offset)
    formatted = [PersonaResponse.model_validate(p) for p in items]
    return PersonaListResponse(items=formatted, total=total)


@router.get("/{persona_id}", response_model=PersonaResponse)
async def get_persona(
    persona_id: int,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Retrieves a single audience persona by ID."""
    persona = await persona_service.get_persona_by_id(db, persona_id)
    if not persona:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "persona_not_found", "message": "Persona not found."},
        )
    return PersonaResponse.model_validate(persona)


@router.post("", response_model=PersonaResponse, status_code=status.HTTP_201_CREATED)
async def create_persona(
    payload: PersonaCreate,
    user: Optional[AuthUser] = Depends(get_optional_user),
    db: AsyncSession = Depends(get_db),
):
    """Creates a custom audience persona for simulation."""
    persona = await persona_service.create_persona(db, payload)
    return PersonaResponse.model_validate(persona)

