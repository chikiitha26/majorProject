from datetime import date, datetime, timezone
from typing import List, Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, field_validator

from app.auth import CurrentUser, get_current_user, require_admin
from app.database.supabase import supabase


# ============================================================
# ROUTER
# ============================================================

router = APIRouter(
    prefix="/todos",
    tags=["Todos"],
)

Priority = Literal["high", "medium", "low"]

# ------------------------------------------------------------
# How the "24 hour window" works
# ------------------------------------------------------------
# Every task belongs to one calendar day (`due_date`, the user's local day).
#
#   Today card   -> tasks of today's date that have not been carried over.
#   Pending card -> tasks that were NOT done by the end of their day.
#                   They are flagged `carried_over = true` the next time the
#                   list is loaded, and stay there (with their original date)
#                   until you complete them and delete them.
#
# Completed tasks are history: they stay struck-out until the page is
# refreshed, then they are no longer returned, so the cards only ever list
# work that is still to do.


# ============================================================
# REQUEST MODELS
# ============================================================

def _clean_text(value: str) -> str:
    value = (value or "").strip()

    if not value:
        raise ValueError("Task text cannot be empty.")

    return value


class TodoCreate(BaseModel):
    text: str = Field(..., max_length=200)
    priority: Priority = "medium"
    # The user's LOCAL date (the server may be in another timezone).
    today: date

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: str) -> str:
        return _clean_text(value)


class TodoUpdate(BaseModel):
    text: Optional[str] = Field(default=None, max_length=200)
    done: Optional[bool] = None
    priority: Optional[Priority] = None

    @field_validator("text")
    @classmethod
    def validate_text(cls, value: Optional[str]) -> Optional[str]:
        return None if value is None else _clean_text(value)


class TodoReorder(BaseModel):
    ids: List[int] = Field(..., max_length=500)


# ============================================================
# HELPERS
# ============================================================

def _public(row: dict) -> dict:
    """Only send the fields the frontend needs."""
    return {
        "id": row["id"],
        "text": row["text"],
        "done": row["done"],
        "priority": row["priority"],
        "position": row["position"],
        "created_at": row.get("created_at"),
        "due_date": row.get("due_date"),
        "carried_over": row.get("carried_over", False),
        "completed_at": row.get("completed_at"),
    }


def _check_today(today: date) -> None:
    """
    The browser tells us its local date. Any timezone on Earth is within one
    day of the server's UTC date, so anything further off is rejected.
    """
    server_today = datetime.now(timezone.utc).date()

    if abs((today - server_today).days) > 1:
        raise HTTPException(
            status_code=400,
            detail="Your device date looks wrong. Please check your clock.",
        )


def _own_todo_or_404(todo_id: int, user: CurrentUser) -> dict:
    # 404 (not 403) so the API never confirms another user's task exists.
    response = (
        supabase
        .table("todos")
        .select("*")
        .eq("id", todo_id)
        .eq("user_id", user.id)
        .limit(1)
        .execute()
    )

    if not response.data:
        raise HTTPException(status_code=404, detail="Task not found")

    return response.data[0]


# ============================================================
# LIST MY TODOS  ->  { today: [...], pending: [...] }
# ============================================================

@router.get("/")
def list_todos(
    today: date = Query(..., description="The user's local date, YYYY-MM-DD"),
    user: CurrentUser = Depends(get_current_user),
):
    _check_today(today)
    today_str = today.isoformat()

    try:
        # Roll over: anything from an earlier day that is still not done
        # moves to Pending. Done on its own day -> stays history.
        (
            supabase
            .table("todos")
            .update({"carried_over": True})
            .eq("user_id", user.id)
            .eq("done", False)
            .eq("carried_over", False)
            .lt("due_date", today_str)
            .execute()
        )

        response = (
            supabase
            .table("todos")
            .select("*")
            .eq("user_id", user.id)
            .order("position")
            .order("id")
            .execute()
        )
        rows = response.data or []

        # Completed (struck-out) tasks disappear on the next load; they only
        # stay visible in the current session so you can see what you ticked.
        todays = [
            _public(r) for r in rows
            if not r.get("done")
            and not r.get("carried_over")
            and r.get("due_date") == today_str
        ]

        pending = sorted(
            (r for r in rows if r.get("carried_over") and not r.get("done")),
            key=lambda r: (r.get("due_date") or "", r["position"], r["id"]),
        )

        return {"today": todays, "pending": [_public(r) for r in pending]}

    except HTTPException:
        raise
    except Exception as error:
        print("LIST TODOS ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to load tasks.")


# ============================================================
# ADMIN: LIST EVERYONE'S TODOS (read-only)
# ============================================================

@router.get("/all")
def list_all_todos(admin: CurrentUser = Depends(require_admin)):
    try:
        response = (
            supabase
            .table("todos")
            .select("*")
            .order("user_id")
            .order("position")
            .execute()
        )
        return response.data or []

    except Exception as error:
        print("LIST ALL TODOS ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to load tasks.")


# ============================================================
# CREATE  (always goes into TODAY -- nothing can be added to Pending)
# ============================================================

@router.post("/")
def create_todo(
    payload: TodoCreate,
    user: CurrentUser = Depends(get_current_user),
):
    _check_today(payload.today)

    try:
        last = (
            supabase
            .table("todos")
            .select("position")
            .eq("user_id", user.id)
            .order("position", desc=True)
            .limit(1)
            .execute()
        )
        next_position = (last.data[0]["position"] + 1) if last.data else 0

        response = (
            supabase
            .table("todos")
            .insert({
                "user_id": user.id,
                "text": payload.text,
                "priority": payload.priority,
                "position": next_position,
                "due_date": payload.today.isoformat(),
                "carried_over": False,
            })
            .execute()
        )

        return _public(response.data[0])

    except HTTPException:
        raise
    except Exception as error:
        print("CREATE TODO ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to add the task.")


# ============================================================
# REORDER (declared before /{todo_id} so "reorder" is not read as an id)
# ============================================================

@router.put("/reorder")
def reorder_todos(
    payload: TodoReorder,
    user: CurrentUser = Depends(get_current_user),
):
    try:
        for position, todo_id in enumerate(payload.ids):
            (
                supabase
                .table("todos")
                .update({"position": position})
                .eq("id", todo_id)
                .eq("user_id", user.id)   # can only move your own tasks
                .execute()
            )

        return {"status": "ok"}

    except Exception as error:
        print("REORDER TODOS ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to save the new order.")


# ============================================================
# UPDATE (tick / untick, rename, change priority)
# ============================================================

@router.patch("/{todo_id}")
def update_todo(
    todo_id: int,
    payload: TodoUpdate,
    user: CurrentUser = Depends(get_current_user),
):
    changes = payload.model_dump(exclude_none=True)

    if not changes:
        raise HTTPException(status_code=400, detail="Nothing to update.")

    _own_todo_or_404(todo_id, user)

    try:
        now = datetime.now(timezone.utc).isoformat()
        changes["updated_at"] = now

        # Remember when it was finished (cleared again if un-ticked).
        if "done" in changes:
            changes["completed_at"] = now if changes["done"] else None

        response = (
            supabase
            .table("todos")
            .update(changes)
            .eq("id", todo_id)
            .eq("user_id", user.id)
            .execute()
        )

        return _public(response.data[0])

    except Exception as error:
        print("UPDATE TODO ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to update the task.")


# ============================================================
# DELETE
#   Today's tasks: can be deleted any time.
#   Pending tasks: can only be deleted once they are completed.
# ============================================================

@router.delete("/{todo_id}")
def delete_todo(
    todo_id: int,
    user: CurrentUser = Depends(get_current_user),
):
    todo = _own_todo_or_404(todo_id, user)

    if todo.get("carried_over") and not todo.get("done"):
        raise HTTPException(
            status_code=400,
            detail="Complete this pending task before deleting it.",
        )

    try:
        (
            supabase
            .table("todos")
            .delete()
            .eq("id", todo_id)
            .eq("user_id", user.id)
            .execute()
        )

        return {"status": "deleted"}

    except Exception as error:
        print("DELETE TODO ERROR:", error)
        raise HTTPException(status_code=500, detail="Failed to delete the task.")
