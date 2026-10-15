"""
Ownership checks for PDFs.

Every route that touches a PDF (directly by id, or indirectly by its
storage_path) goes through here, so one user can never read, summarise,
quiz on, download or delete another user's file.

We answer 404 -- not 403 -- when the PDF belongs to someone else, so the
API doesn't even confirm that the file exists.
"""

from fastapi import HTTPException

from app.auth import CurrentUser
from app.database.supabase import supabase


def _can_access(row: dict, user: CurrentUser) -> bool:
    return user.is_admin or row.get("user_id") == user.id


def get_pdf_for_user(pdf_id: int, user: CurrentUser) -> dict:
    response = (
        supabase
        .table("pdfs")
        .select("*")
        .eq("id", pdf_id)
        .limit(1)
        .execute()
    )

    row = response.data[0] if response.data else None

    if not row or not _can_access(row, user):
        raise HTTPException(status_code=404, detail="PDF not found")

    return row


def get_pdf_by_path_for_user(storage_path: str, user: CurrentUser) -> dict:
    response = (
        supabase
        .table("pdfs")
        .select("*")
        .eq("storage_path", storage_path)
        .limit(1)
        .execute()
    )

    row = response.data[0] if response.data else None

    if not row or not _can_access(row, user):
        raise HTTPException(status_code=404, detail="PDF not found")

    return row
