from fastapi import APIRouter, Depends
from app.auth import CurrentUser, get_current_user
from app.services.pdf.ownership import get_pdf_by_path_for_user
from app.services.pdf.pdf_service import extract_text_from_pdf
from app.services.ai.llm_service import generate_interview_questions
from app.services.activity import log_activity

router = APIRouter(
    prefix="/interview",
    tags=["Interview"]
)


@router.post("/generate")
def interview(
    storage_path: str,
    user: CurrentUser = Depends(get_current_user),
):

    # Only the owner (or an admin) may read this file
    pdf = get_pdf_by_path_for_user(storage_path, user)

    text = extract_text_from_pdf(storage_path)

    questions = generate_interview_questions(text)

    log_activity(user, "interview", f"Mock interview questions ready - {pdf['filename']}", pdf.get("id"))

    return {
        "interview_questions": questions
    }
