"""
AI activity log.

Every time a user does something with the AI features (uploads a PDF,
generates a summary / quiz / flashcards / interview questions, asks the
tutor, finishes a quiz) we write ONE row to the `ai_activity` table.

The dashboard's "AI Activity" card reads those rows back. Rows are always
stored against the verified user id from the login token, so each user
only ever sees their own activity.

Logging must never break the feature it describes, so log_activity()
swallows its own errors.
"""

from typing import Optional

from app.auth import CurrentUser
from app.database.supabase import supabase

# type -> keeps the frontend icon / wording consistent
ACTIVITY_TYPES = {
    "upload",
    "summary",
    "quiz",
    "quiz_completed",
    "flashcards",
    "interview",
    "tutor",
}


def log_activity(
    user: CurrentUser,
    activity_type: str,
    text: str,
    pdf_id: Optional[int] = None,
) -> None:
    if activity_type not in ACTIVITY_TYPES:
        print("ACTIVITY: unknown type", activity_type)
        return

    try:
        supabase.table("ai_activity").insert({
            "user_id": user.id,
            "type": activity_type,
            "text": text[:200],
            "pdf_id": pdf_id,
        }).execute()
    except Exception as error:
        # Never let a logging problem fail the real request.
        print("LOG ACTIVITY ERROR:", error)
