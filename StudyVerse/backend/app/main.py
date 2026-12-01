from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.pdf import router as pdf_router
from app.api.quiz import router as quiz_router
from app.api.summary import router as summary_router
from app.api.flashcards import router as flashcards_router
from app.api.tutor import router as tutor_router
from app.api.interview import router as interview_router
from app.api.todos import router as todos_router
from app.api.activity import router as activity_router
from app.services.ai.llm_service import LLMError
from app.database.supabase import supabase

app = FastAPI(
    title="StudyVerse API",
    version="1.0.0"
)

# =========================
# CORS CONFIGURATION
# =========================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# =========================
# AI ERRORS
# =========================
# When Gemini is overloaded / down, answer with a clean 503 instead of
# crashing with a 500 stack trace.

@app.exception_handler(LLMError)
async def llm_error_handler(request, exc):
    print("AI ERROR:", exc)
    return JSONResponse(
        status_code=503,
        content={
            "detail": "The AI service is busy right now. Please try again in a few seconds."
        },
    )


# =========================
# API ROUTERS
# =========================

app.include_router(pdf_router)
app.include_router(quiz_router)
app.include_router(summary_router)
app.include_router(flashcards_router)
app.include_router(tutor_router)
app.include_router(interview_router)
app.include_router(todos_router)
app.include_router(activity_router)


# =========================
# BASIC TEST ROUTES
# =========================

@app.get("/")
def home():
    return {
        "message": "Welcome to StudyVerse Backend 🚀"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


@app.get("/db-test")
def db_test():
    # Runs a real (tiny) query, so a bad URL/key or a downed database
    # shows up here instead of reporting a false "connected".
    try:
        supabase.table("pdfs").select("id").limit(1).execute()
    except Exception as error:
        print("DB TEST ERROR:", type(error).__name__)
        return JSONResponse(
            status_code=503,
            content={"status": "error", "detail": "Database connection failed."},
        )

    return {
        "status": "ok",
        "message": "Supabase connected successfully"
    }


# =========================
# GEMINI TEST
# =========================

from app.services.ai.llm_service import generate_summary


@app.get("/gemini-test")
def gemini_test():
    response = generate_summary(
        "Database Management System is software that stores data."
    )

    return {
        "response": response
    }


# =========================
# FLASHCARD TEST
# =========================

from app.services.ai.llm_service import generate_flashcards


@app.get("/flashcard-test")
def flashcard_test():
    return {
        "flashcards": generate_flashcards(
            "A DBMS stores, manages and retrieves data. SQL is used to query databases."
        )
    }