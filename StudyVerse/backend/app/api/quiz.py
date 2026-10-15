import json
import re
from collections import defaultdict
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.auth import CurrentUser, get_current_user
from app.database.supabase import supabase
from app.services.pdf.ownership import (
    get_pdf_by_path_for_user,
    get_pdf_for_user,
)
from app.services.pdf.pdf_service import extract_text_from_pdf
from app.services.activity import log_activity
from app.services.ai.llm_service import (
    generate_quiz,
    generate_recommendations,
)


# ============================================================
# ROUTER
# ============================================================

router = APIRouter(
    prefix="/quiz",
    tags=["Quiz"],
)


# ============================================================
# CONSTANTS
# ============================================================

ALLOWED_COUNTS = {5, 10, 15}
ALLOWED_TYPES = {"mcq", "fill_blank", "both"}
ALLOWED_DIFFICULTIES = {"easy", "medium", "hard"}

DIFFICULTY_WEIGHTS = {
    "easy": 0.85,
    "medium": 1.0,
    "hard": 1.15,
}


# ============================================================
# HELPERS
# ============================================================

def clean_text(value: object) -> str:
    """Convert a value to clean text."""
    return str(value).strip()


def parse_quiz_json(raw_text: str) -> List[dict]:
    """
    Parse, clean and validate the JSON returned by the AI model.
    """

    if not raw_text or not raw_text.strip():
        raise HTTPException(
            status_code=502,
            detail="The AI returned an empty quiz response.",
        )

    cleaned = raw_text.strip()

    # Remove markdown code fences.
    cleaned = re.sub(
        r"^```(?:json)?\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )

    cleaned = re.sub(
        r"\s*```$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )

    try:
        parsed = json.loads(cleaned)

    except json.JSONDecodeError as error:
        print("QUIZ JSON PARSE ERROR:", error)
        print("RAW MODEL OUTPUT:", raw_text)

        raise HTTPException(
            status_code=502,
            detail=(
                "The AI returned an invalid quiz format. "
                "Please try generating the quiz again."
            ),
        )

    if not isinstance(parsed, list):
        raise HTTPException(
            status_code=502,
            detail="The AI returned an invalid quiz structure.",
        )

    if not parsed:
        raise HTTPException(
            status_code=502,
            detail=(
                "The AI did not generate any questions. "
                "Please try again."
            ),
        )

    validated_questions = []

    for index, question in enumerate(parsed, start=1):

        if not isinstance(question, dict):
            raise HTTPException(
                status_code=502,
                detail=f"Quiz question {index} has an invalid format.",
            )

        # ----------------------------------------------------
        # Required question text
        # ----------------------------------------------------

        question_text = clean_text(
            question.get("question", "")
        )

        if not question_text:
            raise HTTPException(
                status_code=502,
                detail=(
                    f"Quiz question {index} is missing "
                    "the question text."
                ),
            )

        # ----------------------------------------------------
        # Required type
        # ----------------------------------------------------

        question_type = clean_text(
            question.get("type", "")
        ).lower()

        if question_type not in {"mcq", "fill_blank"}:
            raise HTTPException(
                status_code=502,
                detail=(
                    f"Question {index} has unsupported type: "
                    f"{question_type or 'missing'}."
                ),
            )

        question["question"] = question_text
        question["type"] = question_type

        # ----------------------------------------------------
        # MCQ validation
        # ----------------------------------------------------

        if question_type == "mcq":

            options = question.get("options")

            if not isinstance(options, list):
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"MCQ question {index} must contain "
                        "a valid options list."
                    ),
                )

            options = [
                clean_text(option)
                for option in options
                if clean_text(option)
            ]

            if len(options) < 2:
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"MCQ question {index} must contain "
                        "at least two options."
                    ),
                )

            if len(options) > 6:
                options = options[:6]

            if "correct_index" not in question:
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"MCQ question {index} is missing "
                        "its correct answer."
                    ),
                )

            try:
                correct_index = int(
                    question["correct_index"]
                )
            except (ValueError, TypeError):
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"MCQ question {index} has an invalid "
                        "correct answer index."
                    ),
                )

            if not 0 <= correct_index < len(options):
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"MCQ question {index} has an invalid "
                        "correct answer index."
                    ),
                )

            question["options"] = options
            question["correct_index"] = correct_index

        # ----------------------------------------------------
        # Fill in the blank validation
        # ----------------------------------------------------

        else:

            correct_answer = clean_text(
                question.get("correct_answer", "")
            )

            if not correct_answer:
                raise HTTPException(
                    status_code=502,
                    detail=(
                        f"Fill-in-the-blank question {index} "
                        "is missing its correct answer."
                    ),
                )

            question["correct_answer"] = correct_answer

        # ----------------------------------------------------
        # Analytics fields
        # ----------------------------------------------------

        question["topic"] = clean_text(
            question.get("topic") or "General"
        )

        question["explanation"] = clean_text(
            question.get("explanation") or ""
        )

        validated_questions.append(question)

    return validated_questions


# ============================================================
# GENERATE QUIZ REQUEST
# ============================================================

class QuizGenerateRequest(BaseModel):
    storage_path: str = Field(
        min_length=1,
        description="Supabase storage path of the PDF.",
    )

    num_questions: int = Field(
        default=5,
        description="Number of questions: 5, 10 or 15.",
    )

    question_type: str = Field(
        default="mcq",
        description="mcq, fill_blank or both.",
    )

    difficulty: str = Field(
        default="medium",
        description="easy, medium or hard.",
    )

    @field_validator("storage_path")
    @classmethod
    def validate_storage_path(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError(
                "storage_path cannot be empty."
            )

        return value

    @field_validator("question_type")
    @classmethod
    def validate_question_type(cls, value: str) -> str:
        value = value.strip().lower()

        if value not in ALLOWED_TYPES:
            raise ValueError(
                "question_type must be 'mcq', "
                "'fill_blank', or 'both'."
            )

        return value

    @field_validator("difficulty")
    @classmethod
    def validate_difficulty(cls, value: str) -> str:
        value = value.strip().lower()

        if value not in ALLOWED_DIFFICULTIES:
            raise ValueError(
                "difficulty must be 'easy', "
                "'medium', or 'hard'."
            )

        return value

    @field_validator("num_questions")
    @classmethod
    def validate_num_questions(cls, value: int) -> int:
        if value not in ALLOWED_COUNTS:
            raise ValueError(
                "num_questions must be 5, 10, or 15."
            )

        return value


# ============================================================
# GENERATE QUIZ
# ============================================================

@router.post("/generate")
def create_quiz(
    payload: QuizGenerateRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Generate an AI-powered quiz from an uploaded PDF.

    POST /quiz/generate
    """

    print("\n========================================")
    print("GENERATING QUIZ")
    print("========================================")
    print("Storage Path:", payload.storage_path)
    print("Questions:", payload.num_questions)
    print("Question Type:", payload.question_type)
    print("Difficulty:", payload.difficulty)
    print("========================================")

    # --------------------------------------------------------
    # Make sure this PDF belongs to the logged-in user
    # --------------------------------------------------------

    pdf = get_pdf_by_path_for_user(payload.storage_path, user)

    # --------------------------------------------------------
    # Extract PDF text
    # --------------------------------------------------------

    try:
        text = extract_text_from_pdf(
            payload.storage_path
        )

    except Exception as error:
        print("PDF EXTRACTION ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail=(
                "Unable to read the selected PDF. "
                "Please make sure the PDF exists and "
                "is accessible."
            ),
        )

    if not text or not text.strip():
        raise HTTPException(
            status_code=400,
            detail=(
                "No readable text was found in this PDF. "
                "Please upload a text-based PDF."
            ),
        )

    # --------------------------------------------------------
    # Generate quiz using AI
    # --------------------------------------------------------

    try:
        raw_quiz = generate_quiz(
            text,
            num_questions=payload.num_questions,
            question_type=payload.question_type,
            difficulty=payload.difficulty,
        )

    except Exception as error:
        print("AI QUIZ GENERATION ERROR:", error)

        raise HTTPException(
            status_code=502,
            detail=(
                "Unable to generate the quiz using AI. "
                "Please try again."
            ),
        )

    # --------------------------------------------------------
    # Parse and validate AI response
    # --------------------------------------------------------

    quiz = parse_quiz_json(raw_quiz)

    # --------------------------------------------------------
    # Validate requested question count
    # --------------------------------------------------------

    if len(quiz) < payload.num_questions:
        raise HTTPException(
            status_code=502,
            detail=(
                f"The AI generated only {len(quiz)} "
                f"questions instead of "
                f"{payload.num_questions}. "
                "Please try generating the quiz again."
            ),
        )

    if len(quiz) > payload.num_questions:
        quiz = quiz[:payload.num_questions]

    # --------------------------------------------------------
    # Validate "both" question type
    # --------------------------------------------------------

    if payload.question_type == "both":

        has_mcq = any(
            question["type"] == "mcq"
            for question in quiz
        )

        has_fill_blank = any(
            question["type"] == "fill_blank"
            for question in quiz
        )

        if not has_mcq or not has_fill_blank:
            raise HTTPException(
                status_code=502,
                detail=(
                    "The AI did not generate both question "
                    "types. Please try again."
                ),
            )

    print("Quiz generated successfully.")

    log_activity(
        user,
        "quiz",
        f"Quiz created ({len(quiz)} questions) - {pdf['filename']}",
        pdf.get("id"),
    )
    print("Questions returned:", len(quiz))

    # --------------------------------------------------------
    # Response
    # --------------------------------------------------------

    return {
        "success": True,
        "quiz": quiz,
        "question_type": payload.question_type,
        "difficulty": payload.difficulty,
        "total_questions": len(quiz),
    }


# ============================================================
# SESSION MODELS
# ============================================================

class AnswerPayload(BaseModel):
    question: str = Field(
        min_length=1
    )

    options: Optional[List[str]] = None

    correct_answer: str = Field(
        min_length=1
    )

    user_answer: str = ""

    correct: bool

    explanation: Optional[str] = ""

    topic: Optional[str] = "General"


class SessionSaveRequest(BaseModel):
    title: str = Field(
        min_length=1
    )

    pdf_id: Optional[int] = None

    difficulty: str

    question_type: str

    score: int = Field(
        ge=0
    )

    total: int = Field(
        ge=1
    )

    time_taken: int = Field(
        ge=0,
        description="Time taken in seconds.",
    )

    answers: List[AnswerPayload]

    @field_validator("difficulty")
    @classmethod
    def validate_session_difficulty(
        cls,
        value: str,
    ) -> str:
        value = value.strip().lower()

        if value not in ALLOWED_DIFFICULTIES:
            raise ValueError(
                "difficulty must be 'easy', "
                "'medium', or 'hard'."
            )

        return value

    @field_validator("question_type")
    @classmethod
    def validate_session_question_type(
        cls,
        value: str,
    ) -> str:
        value = value.strip().lower()

        if value not in ALLOWED_TYPES:
            raise ValueError(
                "question_type must be 'mcq', "
                "'fill_blank', or 'both'."
            )

        return value

    @field_validator("title")
    @classmethod
    def validate_title(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError(
                "Quiz title cannot be empty."
            )

        return value


# ============================================================
# SAVE QUIZ SESSION
# ============================================================

@router.post("/sessions")
def save_session(
    payload: SessionSaveRequest,
    user: CurrentUser = Depends(get_current_user),
):

    try:

        if payload.score > payload.total:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Score cannot be greater than "
                    "total questions."
                ),
            )

        if len(payload.answers) != payload.total:
            raise HTTPException(
                status_code=400,
                detail=(
                    "The number of answers must match "
                    "the total number of questions."
                ),
            )

        percentage = round(
            (payload.score / payload.total) * 100,
            1,
        )

        # A session may only point at one of the user's own PDFs
        if payload.pdf_id is not None:
            get_pdf_for_user(payload.pdf_id, user)

        # ----------------------------------------------------
        # Save session
        # ----------------------------------------------------

        session_response = (
            supabase
            .table("quiz_sessions")
            .insert({
                "user_id": user.id,
                "title": payload.title,
                "pdf_id": payload.pdf_id,
                "difficulty": payload.difficulty,
                "question_type": payload.question_type,
                "score": payload.score,
                "total": payload.total,
                "percentage": percentage,
                "time_taken": payload.time_taken,
            })
            .execute()
        )

        session_row = (
            session_response.data[0]
            if session_response.data
            else None
        )

        if not session_row:
            raise HTTPException(
                status_code=500,
                detail="Failed to create quiz session.",
            )

        session_id = session_row["id"]

        # ----------------------------------------------------
        # Save answers
        # ----------------------------------------------------

        answer_rows = []

        for answer in payload.answers:
            answer_rows.append({
                "user_id": user.id,
                "session_id": session_id,
                "question": answer.question,
                "options": answer.options,
                "correct_answer": answer.correct_answer,
                "user_answer": answer.user_answer,
                "correct": answer.correct,
                "explanation": answer.explanation or "",
                "topic": answer.topic or "General",
            })

        if answer_rows:

            answer_response = (
                supabase
                .table("quiz_answers")
                .insert(answer_rows)
                .execute()
            )

            if not answer_response.data:
                print(
                    "WARNING: Quiz session created but "
                    "answers were not returned after insert."
                )

        log_activity(
            user,
            "quiz_completed",
            f"Quiz completed - {payload.title or 'Quiz'} "
            f"({payload.score}/{payload.total})",
            payload.pdf_id,
        )

        return {
            "success": True,
            "session": session_row,
            "message": "Quiz session saved successfully.",
        }

    except HTTPException:
        raise

    except Exception as error:
        print("SAVE SESSION ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Failed to save quiz session.",
        )


# ============================================================
# GET ALL SESSIONS
# ============================================================

@router.get("/sessions")
def get_sessions(user: CurrentUser = Depends(get_current_user)):

    try:
        response = (
            supabase
            .table("quiz_sessions")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at", desc=True)
            .execute()
        )

        return response.data or []

    except Exception as error:

        print("GET SESSIONS ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Failed to load quiz sessions.",
        )


# ============================================================
# GET SESSION ANSWERS
# ============================================================

@router.get("/sessions/{session_id}/answers")
def get_session_answers(
    session_id: int,
    user: CurrentUser = Depends(get_current_user),
):

    try:

        # The session itself must belong to the user (admins may view any)
        session_check = (
            supabase
            .table("quiz_sessions")
            .select("id, user_id")
            .eq("id", session_id)
            .limit(1)
            .execute()
        )

        session_row = (
            session_check.data[0] if session_check.data else None
        )

        if not session_row or (
            not user.is_admin
            and session_row.get("user_id") != user.id
        ):
            raise HTTPException(
                status_code=404,
                detail="Quiz session not found.",
            )

        response = (
            supabase
            .table("quiz_answers")
            .select("*")
            .eq("session_id", session_id)
            .execute()
        )

        return response.data or []

    except HTTPException:
        raise

    except Exception as error:

        print("GET SESSION ANSWERS ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Failed to load session answers.",
        )


# ============================================================
# DELETE SESSION
# ============================================================

@router.delete("/sessions/{session_id}")
def delete_session(
    session_id: int,
    user: CurrentUser = Depends(get_current_user),
):

    try:

        response = (
            supabase
            .table("quiz_sessions")
            .delete()
            .eq("id", session_id)
            .eq("user_id", user.id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Quiz session not found.",
            )

        return {
            "success": True,
            "message": "Quiz session deleted successfully.",
            "id": session_id,
        }

    except HTTPException:
        raise

    except Exception as error:

        print("DELETE SESSION ERROR:", error)

        raise HTTPException(
            status_code=500,
            detail="Failed to delete quiz session.",
        )


# ============================================================
# ANALYTICS HELPERS
# ============================================================

def compute_topic_trend(topic_answers_sorted):

    number_of_answers = len(
        topic_answers_sorted
    )

    if number_of_answers < 2:
        return {
            "trend": "not_enough_data",
            "delta": 0,
            "earlier_accuracy": None,
            "recent_accuracy": None,
        }

    midpoint = number_of_answers // 2

    earlier = topic_answers_sorted[:midpoint]
    recent = topic_answers_sorted[midpoint:]

    earlier_accuracy = round(
        sum(
            1
            for answer in earlier
            if answer.get("correct") is True
        )
        / len(earlier)
        * 100,
        1,
    )

    recent_accuracy = round(
        sum(
            1
            for answer in recent
            if answer.get("correct") is True
        )
        / len(recent)
        * 100,
        1,
    )

    delta = round(
        recent_accuracy - earlier_accuracy,
        1,
    )

    if delta > 5:
        trend = "improving"

    elif delta < -5:
        trend = "declining"

    else:
        trend = "steady"

    return {
        "trend": trend,
        "delta": delta,
        "earlier_accuracy": earlier_accuracy,
        "recent_accuracy": recent_accuracy,
    }


# ============================================================
# GET ANALYTICS
# ============================================================

@router.get("/analytics")
def get_analytics(
    pdf_id: Optional[int] = None,
    user: CurrentUser = Depends(get_current_user),
):

    try:

        # ----------------------------------------------------
        # Fetch sessions
        # ----------------------------------------------------

        sessions_query = (
            supabase
            .table("quiz_sessions")
            .select("*")
            .eq("user_id", user.id)
            .order("created_at")
        )

        if pdf_id is not None:
            sessions_query = sessions_query.eq(
                "pdf_id",
                pdf_id,
            )

        sessions_response = (
            sessions_query.execute()
        )

        sessions = (
            sessions_response.data or []
        )

        # ----------------------------------------------------
        # No history
        # ----------------------------------------------------

        if not sessions:

            return {
                "success": True,
                "average_percentage": 0,
                "difficulty_adjusted_average": 0,
                "total_sessions": 0,
                "trend": [],
                "weak_topics": [],
                "recommendations": (
                    "Complete a quiz to start seeing "
                    "your personalized analysis here."
                ),
            }

        # ----------------------------------------------------
        # Fetch answers
        # ----------------------------------------------------

        answers_response = (
            supabase
            .table("quiz_answers")
            .select(
                "*, quiz_sessions(created_at, pdf_id)"
            )
            .eq("user_id", user.id)
            .execute()
        )

        all_answers = (
            answers_response.data or []
        )

        session_ids = {
            session["id"]
            for session in sessions
            if "id" in session
        }

        answers = [
            answer
            for answer in all_answers
            if answer.get("session_id")
            in session_ids
        ]

        # ----------------------------------------------------
        # Average score
        # ----------------------------------------------------

        percentages = [
            float(session.get("percentage") or 0)
            for session in sessions
        ]

        average_percentage = round(
            sum(percentages)
            / len(percentages),
            1,
        )

        # ----------------------------------------------------
        # Difficulty-adjusted score
        # ----------------------------------------------------

        adjusted_scores = []

        for session in sessions:

            percentage = float(
                session.get("percentage") or 0
            )

            difficulty = (
                session.get("difficulty")
                or "medium"
            )

            weight = DIFFICULTY_WEIGHTS.get(
                difficulty,
                1.0,
            )

            adjusted_scores.append(
                min(
                    100,
                    percentage * weight,
                )
            )

        difficulty_adjusted_average = round(
            sum(adjusted_scores)
            / len(adjusted_scores),
            1,
        )

        # ----------------------------------------------------
        # Score trend
        # ----------------------------------------------------

        trend = [
            {
                "date": session.get(
                    "created_at"
                ),
                "percentage": float(
                    session.get("percentage") or 0
                ),
                "title": session.get(
                    "title",
                    "Quiz",
                ),
            }
            for session in sessions
        ]

        # ----------------------------------------------------
        # Sort answers chronologically
        # ----------------------------------------------------

        for answer in answers:

            session_info = (
                answer.get("quiz_sessions")
                or {}
            )

            answer["_created_at"] = (
                session_info.get(
                    "created_at"
                )
                or ""
            )

        answers.sort(
            key=lambda answer:
            answer.get("_created_at", "")
        )

        # ----------------------------------------------------
        # Group answers by topic
        # ----------------------------------------------------

        topic_answers = defaultdict(list)

        for answer in answers:

            topic = (
                answer.get("topic")
                or "General"
            )

            topic_answers[
                topic
            ].append(answer)

        # ----------------------------------------------------
        # Calculate weak topics
        # ----------------------------------------------------

        weak_topics = []

        for topic, topic_answers_list in (
            topic_answers.items()
        ):

            if len(topic_answers_list) < 2:
                continue

            correct_count = sum(
                1
                for answer in topic_answers_list
                if answer.get("correct") is True
            )

            attempts = len(
                topic_answers_list
            )

            accuracy = round(
                correct_count
                / attempts
                * 100,
                1,
            )

            trend_info = compute_topic_trend(
                topic_answers_list
            )

            weak_topics.append({
                "topic": topic,
                "accuracy": accuracy,
                "attempts": attempts,
                "trend": trend_info["trend"],
                "trend_delta": trend_info["delta"],
            })

        # Lowest accuracy first.
        weak_topics.sort(
            key=lambda topic:
            topic["accuracy"]
        )

        weak_topics = weak_topics[:5]

        # ----------------------------------------------------
        # AI recommendations
        # ----------------------------------------------------

        try:

            recommendations = (
                generate_recommendations(
                    [
                        topic["topic"]
                        for topic in weak_topics
                    ],
                    average_percentage,
                )
            )

        except Exception as error:

            print(
                "RECOMMENDATIONS ERROR:",
                error,
            )

            recommendations = (
                "Keep practicing consistently. "
                "Personalized recommendations will "
                "appear as you complete more quizzes."
            )

        # ----------------------------------------------------
        # Final response
        # ----------------------------------------------------

        return {
            "success": True,
            "average_percentage": average_percentage,
            "difficulty_adjusted_average": (
                difficulty_adjusted_average
            ),
            "total_sessions": len(sessions),
            "trend": trend,
            "weak_topics": weak_topics,
            "recommendations": recommendations,
        }

    except HTTPException:
        raise

    except Exception as error:

        print(
            "ANALYTICS ERROR:",
            error,
        )

        raise HTTPException(
            status_code=500,
            detail="Failed to load quiz analytics.",
        )