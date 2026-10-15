"""
Who is making this request?

The frontend sends the user's Supabase access token:
    Authorization: Bearer <jwt>

We verify that token with Supabase, then load the user's profile
(username + role). The identity ALWAYS comes from the verified token --
never from anything the browser sends in the body, query or URL -- so a
user cannot pretend to be someone else.
"""

import time
from dataclasses import dataclass
from typing import Optional

from fastapi import Depends, Header, HTTPException

from app.database.supabase import supabase


@dataclass(frozen=True)
class CurrentUser:
    id: str                      # auth.users.id == profiles.id (uuid)
    username: Optional[str]
    email: Optional[str]
    role: str                    # 'student' | 'admin'

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


# Tiny in-memory cache so every API call doesn't pay for a round trip to
# Supabase Auth + a profile lookup. A role change takes effect within TTL.
_CACHE: dict = {}
_TTL_SECONDS = 30
_MAX_ENTRIES = 500


def _unauthorized(message: str = "Please log in to continue.") -> HTTPException:
    return HTTPException(
        status_code=401,
        detail=message,
        headers={"WWW-Authenticate": "Bearer"},
    )


def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _unauthorized()

    token = authorization[7:].strip()

    if not token:
        raise _unauthorized()

    now = time.time()
    cached = _CACHE.get(token)

    if cached and cached[0] > now:
        return cached[1]

    # 1) Ask Supabase Auth whether this token is genuine and unexpired.
    try:
        auth_response = supabase.auth.get_user(token)
        auth_user = auth_response.user if auth_response else None
    except Exception as error:
        print("AUTH ERROR:", error)
        auth_user = None

    if not auth_user:
        raise _unauthorized("Your session has expired. Please log in again.")

    # 2) Load username + role from profiles.
    profile = {}

    try:
        profile_response = (
            supabase
            .table("profiles")
            .select("username, role")
            .eq("id", auth_user.id)
            .limit(1)
            .execute()
        )

        if profile_response.data:
            profile = profile_response.data[0]

    except Exception as error:
        print("PROFILE LOOKUP ERROR:", error)

    user = CurrentUser(
        id=str(auth_user.id),
        username=profile.get("username"),
        email=auth_user.email,
        role=profile.get("role") or "student",
    )

    if len(_CACHE) >= _MAX_ENTRIES:
        for key in [k for k, v in _CACHE.items() if v[0] <= now]:
            _CACHE.pop(key, None)

        if len(_CACHE) >= _MAX_ENTRIES:
            _CACHE.clear()

    _CACHE[token] = (now + _TTL_SECONDS, user)

    return user


def require_admin(
    user: CurrentUser = Depends(get_current_user),
) -> CurrentUser:
    """Use as a dependency on admin-only routes (for the admin pages later)."""
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Admin access required.")

    return user
