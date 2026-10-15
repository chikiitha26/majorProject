from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from app.auth import CurrentUser, get_current_user
from app.database.supabase import supabase

router = APIRouter(
    prefix="/activity",
    tags=["AI Activity"],
)


# Activity only lives for 24 hours, then it disappears from the feed.
RETENTION = timedelta(hours=24)


@router.get("/")
def list_my_activity(
    limit: int = Query(default=20, ge=1, le=100),
    user: CurrentUser = Depends(get_current_user),
):
    """The logged-in user's own AI activity from the last 24 hours, newest first."""
    try:
        cutoff = (datetime.now(timezone.utc) - RETENTION).isoformat()

        # Housekeeping: permanently remove this user's expired rows.
        (
            supabase
            .table("ai_activity")
            .delete()
            .eq("user_id", user.id)
            .lt("created_at", cutoff)
            .execute()
        )

        response = (
            supabase
            .table("ai_activity")
            .select("id, type, text, created_at")
            .eq("user_id", user.id)
            .gte("created_at", cutoff)
            .order("created_at", desc=True)
            .limit(limit)
            .execute()
        )
        return response.data or []

    except Exception as error:
        print("LIST ACTIVITY ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to load AI activity.")


@router.delete("/")
def clear_my_activity(user: CurrentUser = Depends(get_current_user)):
    """Clear only the logged-in user's activity."""
    try:
        (
            supabase
            .table("ai_activity")
            .delete()
            .eq("user_id", user.id)
            .execute()
        )
        return {"status": "cleared"}

    except Exception as error:
        print("CLEAR ACTIVITY ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to clear AI activity.")
