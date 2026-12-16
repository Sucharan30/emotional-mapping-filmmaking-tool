"""
routers/auth.py — Authentication / Studio Mode Status router.
"""

from typing import Optional

from fastapi import APIRouter, Depends

from auth import AuthUser, get_optional_user
from config import settings
from schemas import AuthMeResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me", response_model=AuthMeResponse)
async def get_me(user: Optional[AuthUser] = Depends(get_optional_user)):
    """
    Returns studio authentication status and current user identity when authenticated.
    In local auth-free mode, returns auth_enabled=False cleanly with no fake user UUID.
    """
    auth_enabled = settings.auth_mode == "supabase"
    return AuthMeResponse(
        id=user.id if user else None,
        email=user.email if user else None,
        auth_enabled=auth_enabled,
        mode="supabase" if auth_enabled else "local",
    )
