from typing import List, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.auth import CurrentUser, get_current_user
from app.services.pdf.ownership import get_pdf_by_path_for_user
from app.services.pdf.text_cache import get_pdf_index
from app.services.pdf.retrieval import select_context
from app.services.ai.llm_service import ask_tutor
from app.services.activity import log_activity

router = APIRouter(
    prefix="/tutor",
    tags=["AI Tutor"]
)

MAX_HISTORY_TURNS = 6          # only the last few messages are sent to the AI
MAX_TURN_CHARS = 1500          # a long old answer is trimmed, not sent in full


class ChatTurn(BaseModel):
    role: Literal["user", "ai"]
    content: str = Field(..., max_length=20000)


class TutorRequest(BaseModel):
    storage_path: str
    question: str = Field(..., max_length=2000)
    history: List[ChatTurn] = Field(default_factory=list, max_length=50)

    @field_validator("question")
    @classmethod
    def validate_question(cls, value: str) -> str:
        value = (value or "").strip()
        if not value:
            raise ValueError("Please type a question.")
        return value


@router.post("/ask")
def tutor(
    request: TutorRequest,
    user: CurrentUser = Depends(get_current_user),
):

    # Only the owner (or an admin) may read this file
    pdf = get_pdf_by_path_for_user(request.storage_path, user)

    # Text + search index come from memory after the first question
    try:
        index = get_pdf_index(request.storage_path)
    except Exception as error:
        print("TUTOR PDF READ ERROR:", error)
        raise HTTPException(status_code=500, detail="Unable to read the selected PDF.")

    if not index.text.strip():
        raise HTTPException(
            status_code=400,
            detail="No readable text was found in this PDF. Please upload a text-based PDF.",
        )

    # Keep only the last few turns, trimmed
    history = [
        {"role": turn.role, "content": turn.content[:MAX_TURN_CHARS]}
        for turn in request.history[-MAX_HISTORY_TURNS:]
    ]

    previous_question = next(
        (t["content"] for t in reversed(history) if t["role"] == "user"), ""
    )

    # Small PDF -> whole text. Big PDF -> only the parts relevant to the question.
    context = select_context(index, request.question, previous_question)

    try:
        answer = ask_tutor(
            text=context,
            question=request.question,
            history=history,
        )
    except Exception as error:
        print("TUTOR AI ERROR:", error)
        raise HTTPException(status_code=502, detail="The tutor could not answer right now. Please try again.")

    log_activity(user, "tutor", f"Asked AI Tutor - {pdf['filename']}", pdf.get("id"))

    return {
        "answer": answer
    }
