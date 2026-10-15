import os
from dotenv import load_dotenv
from google import genai

load_dotenv()

client = genai.Client(
    api_key=os.getenv("GEMINI_API_KEY")
)


def generate_summary(text: str):
    prompt = f"""
    Summarize the following study material in simple points.
    Write in plain text only. Do not use Markdown symbols such as #, *, ** or backticks. For lists, start each line with a dash and a space.

    {text}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text


def generate_quiz(text: str, num_questions: int = 5, question_type: str = "mcq", difficulty: str = "medium"):
    schema_instructions = """
    Return ONLY valid JSON — no markdown code fences, no explanations, no extra text
    before or after. The JSON must be an array. Every question object must include a
    "type" field set to either "mcq" or "fill_blank", plus a "topic" (a short 2-4 word
    label for the specific concept being tested, e.g. "Database Normalization" or
    "Binary Search Trees") and an "explanation" (1-2 sentences explaining why the
    correct answer is correct). Use one of these two shapes:

    MCQ shape:
    {
      "type": "mcq",
      "question": "string",
      "options": ["string", "string", "string", "string"],
      "correct_index": 0,
      "topic": "string",
      "explanation": "string"
    }

    Fill-in-the-blank shape:
    {
      "type": "fill_blank",
      "question": "string, with the key term replaced by a blank shown as ____",
      "correct_answer": "string, the exact word or short phrase that fills the blank",
      "topic": "string",
      "explanation": "string"
    }

    Rules:
    - MCQ questions must have exactly 4 options, and "correct_index" is the 0-based
      index (0-3) of the correct option.
    - Fill-in-the-blank questions must contain exactly one blank, shown as "____",
      and "correct_answer" must be a single word or short phrase.
    - "topic" should be specific enough to be useful for grouping questions by
      subject area (not just "General").
    - Output must be a raw JSON array. Nothing else.
    """

    if question_type == "fill_blank":
        instruction = (
            f"Generate exactly {num_questions} fill-in-the-blank questions at a "
            f"{difficulty} difficulty level from the following study material. "
            f"Every question object must use \"type\": \"fill_blank\"."
        )
    elif question_type == "both":
        instruction = (
            f"Generate exactly {num_questions} questions at a {difficulty} difficulty "
            f"level from the following study material, mixing both question types "
            f"roughly evenly: some with \"type\": \"mcq\" and some with "
            f"\"type\": \"fill_blank\"."
        )
    else:  # mcq
        instruction = (
            f"Generate exactly {num_questions} multiple-choice questions at a "
            f"{difficulty} difficulty level from the following study material. "
            f"Every question object must use \"type\": \"mcq\"."
        )

    prompt = f"""
    You are an expert teacher.

    {instruction}

    {schema_instructions}

    Study Material:

    {text}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text


def generate_recommendations(weak_topics: list, average_percentage: float):
    """
    Given a list of weak topic names (worst-performing first) and the
    student's overall average score, produce a short, encouraging,
    actionable set of study recommendations.
    """
    if not weak_topics:
        topics_str = "No clearly weak topics — performance has been fairly even across topics."
    else:
        topics_str = ", ".join(weak_topics)

    prompt = f"""
    You are a supportive academic coach reviewing a student's quiz performance.

    Overall average score: {average_percentage:.0f}%
    Weakest topics (worst performing first): {topics_str}

    Write 3-4 short, specific, encouraging recommendations (as a bullet list,
    each starting with "- ") for what this student should focus on studying
    next. Be concrete about the topics, not generic. Keep the whole response
    under 120 words. Write in plain text only. Do not use Markdown symbols such as #, *, ** or backticks. For lists, start each line with a dash and a space.
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text


def generate_flashcards(text: str):

    prompt = f"""
    You are an expert teacher.

    Generate 10 flashcards from the following study material.

    Write in plain text only. Do not use Markdown symbols such as #, *, ** or backticks. For lists, start each line with a dash and a space.

    Format each flashcard like this:

    Front: Question
    Back: Answer

    Study Material:

    {text}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text


def ask_tutor(text: str, question: str, history: list | None = None):
    """
    `text` is either the whole PDF (small files) or the most relevant excerpts
    (big files). `history` is the last few chat turns, oldest first, as
    [{"role": "user" | "ai", "content": "..."}], so follow-up questions work.
    """

    conversation = ""
    if history:
        lines = []
        for turn in history:
            speaker = "Student" if turn.get("role") == "user" else "Tutor"
            lines.append(f"{speaker}: {turn.get('content', '')}")
        conversation = "Conversation so far:\n" + "\n".join(lines) + "\n\n"

    prompt = f"""
    You are StudyVerse AI Tutor.

    The student's uploaded notes are below (for long PDFs these are the most
    relevant excerpts, not the whole file).

    Rules:
    - If the answer is in the notes, answer from them and say it is from the
      uploaded notes.
    - If it is not in the notes, answer from your own knowledge and clearly say
      it is general knowledge, not from the notes.
    - Use the conversation so far to understand follow-up questions.
    - Be simple, clear and student-friendly. Be concise: short answer first,
      then a brief explanation or example only if it helps.
    - Write in plain text only. Do not use Markdown symbols such as #, *, ** or backticks. For lists, start each line with a dash and a space.

    Uploaded notes:
    {text}

    {conversation}Student Question:
    {question}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text


def generate_interview_questions(text: str):

    prompt = f"""
    You are an experienced technical interviewer.

    Based on the following study material, generate:

    - 10 interview questions
    - Start with basic questions
    - Then intermediate
    - Then advanced
    - Mention the expected answer after each question.
    - Write in plain text only. Do not use Markdown symbols such as #, *, ** or backticks. For lists, start each line with a dash and a space.

    Study Material:

    {text}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash",
        contents=prompt
    )

    return response.text