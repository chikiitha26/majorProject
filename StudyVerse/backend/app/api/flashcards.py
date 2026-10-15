from fastapi import APIRouter, Depends
from app.auth import CurrentUser, get_current_user
from app.services.pdf.ownership import get_pdf_by_path_for_user
from app.services.pdf.pdf_service import extract_text_from_pdf
from app.services.ai.llm_service import generate_flashcards
from app.services.activity import log_activity

router = APIRouter(
    prefix="/flashcards",
    tags=["Flashcards"]
)

@router.post("/generate")
def create_flashcards(
    storage_path: str,
    user: CurrentUser = Depends(get_current_user),
):

    # Only the owner (or an admin) may read this file
    pdf = get_pdf_by_path_for_user(storage_path, user)

    text = extract_text_from_pdf(storage_path)

    flashcards = generate_flashcards(text)

    log_activity(user, "flashcards", f"Flashcards ready - {pdf['filename']}", pdf.get("id"))

    return {
        "flashcards": flashcards
    }
