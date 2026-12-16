"""
auth/dependencies.py — FastAPI dependency for optional / reversible authentication.

During the active auth-free phase (auth_mode != 'supabase'), routes do NOT
require authentication and no fake DEV_USER UUID is generated.
SupabaseAuthProvider remains intact so Supabase JWT enforcement can be
re-enabled via AUTH_MODE=supabase later.
"""

from __future__ import annotations

from typing import Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from auth.base import AuthUser, AuthenticationError
from auth.supabase_auth import SupabaseAuthProvider
from config import settings

_bearer = HTTPBearer(auto_error=False)

# Singleton — swap this to change providers without touching routers.
_auth_provider = SupabaseAuthProvider()


async def get_optional_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_bearer),
) -> Optional[AuthUser]:
    """
    FastAPI dependency:
    - When auth_mode == 'supabase': verifies Bearer token via SupabaseAuthProvider (or 401).
    - Otherwise (default local/auth-free development): returns None cleanly without dummy UUIDs.
    """
    if settings.auth_mode != "supabase":
        return None

    if credentials is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={
                "code": "missing_token",
                "message": "Authentication required. Please sign in.",
            },
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        return await _auth_provider.verify_token(credentials.credentials)
    except AuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "invalid_token", "message": exc.message},
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    user: Optional[AuthUser] = Depends(get_optional_user),
) -> Optional[AuthUser]:
    """Backward-compatible alias delegating to get_optional_user."""
    return user
