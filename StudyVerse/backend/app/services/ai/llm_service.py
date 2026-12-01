"""
StudyVerse - LLM service (Google Gemini)

Every AI feature in the app goes through this file:

    generate_summary(text)                      -> plain text
    generate_quiz(text, n, type, difficulty)    -> JSON string (array of questions)
    generate_flashcards(text)                   -> plain text ("Front:" / "Back:" pairs)
    ask_tutor(text, question, history)          -> plain text
    generate_interview_questions(text)          -> plain text

The public function names, arguments and return types are the same as before,
so no other file needs to change.

What this version adds
----------------------
- One shared `_generate()` helper: timeout, automatic retry with backoff on
  rate-limit / server errors, and a clear error when the model returns nothing.
- Model, timeout and size limits are configurable from .env (all optional).
- Very long PDFs are sampled (start + middle + end) instead of failing.
- Quiz: JSON mode, server-side validation, retry when the AI returns too few
  or malformed questions, shuffled MCQ options (the AI over-uses option A/B),
  cleaned fill-in-the-blank questions and normalised topic names so that
  "Weak Topics" in My Analysis groups correctly.
- Plain-text answers are scrubbed of stray Markdown.

Optional .env settings
----------------------
    GEMINI_API_KEY=...            (required)
    GEMINI_MODEL=gemini-3.5-flash
    GEMINI_FALLBACK_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite
    GEMINI_TIMEOUT_SECONDS=45
    LLM_MAX_INPUT_CHARS=24000
"""

import json
import logging
import os
import random
import re
import time
from typing import Callable, List, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

load_dotenv()

logger = logging.getLogger(__name__)


# ============================================================
# CONFIGURATION
# ============================================================

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")

# If the main model is overloaded (503) or too slow (504), these lighter models are tried
# automatically, in order. Unknown / retired names are skipped by themselves.
FALLBACK_MODELS = [
    m.strip()
    for m in os.getenv("GEMINI_FALLBACK_MODELS", "gemini-3.5-flash-lite,gemini-3.1-flash-lite").split(",")
    if m.strip()
]

REQUEST_TIMEOUT_SECONDS = int(os.getenv("GEMINI_TIMEOUT_SECONDS", "45"))     # per attempt
TOTAL_BUDGET_SECONDS = int(os.getenv("GEMINI_TOTAL_BUDGET_SECONDS", "110"))  # all attempts together
MAX_INPUT_CHARS = int(os.getenv("LLM_MAX_INPUT_CHARS", "24000"))
MAX_QUIZ_CHARS = int(os.getenv("LLM_MAX_QUIZ_CHARS", "20000"))   # smaller input = faster quiz

# How hard Gemini "thinks" before answering. Less thinking = much faster.
# One of: minimal, low, medium, high  (or "off" to send no thinking setting).
THINKING_LEVEL = os.getenv("GEMINI_THINKING_LEVEL", "low").strip().lower()
_thinking_supported = THINKING_LEVEL not in {"", "off", "none"}

RETRYABLE_STATUS_CODES = {408, 429, 500, 502, 503, 504}
QUIZ_MAX_ATTEMPTS = 2                # regenerate a quiz this many times if it is bad
TUTOR_HISTORY_TURNS = 10             # how many previous chat turns the tutor sees
TUTOR_MAX_INPUT_CHARS = 30000

_dead_models = set()                 # models that returned "not found" - never tried again


class LLMError(RuntimeError):
    """Raised when the AI could not produce a usable answer."""


_API_KEY = os.getenv("GEMINI_API_KEY")

if not _API_KEY:
    logger.warning("GEMINI_API_KEY is not set - AI features will fail until it is.")

def _http_options() -> types.HttpOptions:
    kwargs = {"timeout": REQUEST_TIMEOUT_SECONDS * 1000}
    try:
        # We do our own retry + model fallback below. Turning off the SDK's hidden
        # retries stops one overloaded request from silently taking minutes.
        kwargs["retry_options"] = types.HttpRetryOptions(attempts=1)
    except Exception:
        pass
    return types.HttpOptions(**kwargs)


client = genai.Client(api_key=_API_KEY, http_options=_http_options())


# ============================================================
# SHARED PROMPT PIECES
# ============================================================

PLAIN_TEXT_RULE = (
    "Write in plain text only. Do not use Markdown symbols such as #, *, ** or "
    "backticks. For lists, start each line with a dash and a space."
)

BASE_SYSTEM = (
    "You are the AI engine of StudyVerse, a study app for students. "
    "Use only the study material you are given as your source of facts, "
    "never invent information that is not supported by it, and keep the "
    "language simple, accurate and student-friendly."
)


# ============================================================
# LOW-LEVEL HELPERS
# ============================================================

def _model_chain() -> List[str]:
    chain = [MODEL_NAME] + [m for m in FALLBACK_MODELS if m != MODEL_NAME]
    alive = [m for m in chain if m not in _dead_models]
    return alive or chain


def _generate(
    prompt: str,
    *,
    system: str = BASE_SYSTEM,
    temperature: float = 0.4,
    max_output_tokens: int = 16384,
    json_mode: bool = False,
) -> str:
    """
    Single place that talks to Gemini.

    - Overloaded (503), too slow (504), rate limited (429): waits a moment, then
      moves on to the next model in the fallback list.
    - A model that does not exist (404) is skipped for good.
    - A thinking setting the model rejects (400) is dropped automatically.
    - Always returns non-empty text, or raises LLMError within ~TOTAL_BUDGET_SECONDS.
    """

    global _thinking_supported

    def build_config() -> types.GenerateContentConfig:
        kwargs = dict(
            system_instruction=system,
            temperature=temperature,
            max_output_tokens=max_output_tokens,
            response_mime_type="application/json" if json_mode else "text/plain",
        )
        if _thinking_supported:
            kwargs["thinking_config"] = types.ThinkingConfig(thinking_level=THINKING_LEVEL)
        return types.GenerateContentConfig(**kwargs)

    chain = _model_chain()
    max_attempts = len(chain) + 1          # main model gets one extra try
    began = time.perf_counter()
    last_error: Optional[Exception] = None
    model_index = 0

    for attempt in range(1, max_attempts + 1):

        if time.perf_counter() - began > TOTAL_BUDGET_SECONDS:
            break

        model = chain[min(model_index, len(chain) - 1)]
        started = time.perf_counter()

        try:
            response = client.models.generate_content(
                model=model,
                contents=prompt,
                config=build_config(),
            )

            text = (response.text or "").strip()

            print(
                f"[LLM] {model} answered in {time.perf_counter() - started:.1f}s "
                f"(input {len(prompt)} chars, output {len(text)} chars, "
                f"thinking={THINKING_LEVEL if _thinking_supported else 'off'})"
            )

            if not text:
                reason = ""
                try:
                    reason = str(response.candidates[0].finish_reason)
                except Exception:
                    pass
                print(f"[LLM] Empty answer from {model} (finish reason: {reason or 'unknown'}).")
                raise LLMError(f"The AI returned an empty response ({reason or 'unknown reason'}).")

            return text

        except genai_errors.APIError as error:
            last_error = error
            code = getattr(error, "code", None)
            print(f"[LLM] {model} failed with {code}: {str(error)[:200]}")

            if code == 404:                                   # model does not exist for this key
                _dead_models.add(model)
                chain = _model_chain()
                model_index = 0 if model_index >= len(chain) else model_index
                continue

            if code == 400 and _thinking_supported:           # thinking setting not accepted
                print("[LLM] Retrying without the thinking setting.")
                _thinking_supported = False
                continue

            if code not in RETRYABLE_STATUS_CODES:            # bad key, blocked prompt, ...
                break

            model_index += 1                                   # try the next model

        except LLMError as error:                              # empty answer
            last_error = error
            model_index += 1

        except Exception as error:                             # network hiccup, local timeout
            last_error = error
            print(f"[LLM] {model} request error: {error}")
            model_index += 1

        time.sleep(min(1.0 + attempt * 0.5, 3.0))

    print(f"[LLM] Giving up after {time.perf_counter() - began:.0f}s: {last_error}")
    raise LLMError(f"AI request failed: {last_error}") from last_error


def _prepare_text(text: str, max_chars: int = MAX_INPUT_CHARS) -> str:
    """
    Clean and cap the study material.
    If it is too long, keep the beginning, the middle and the end so the
    AI still sees the whole document instead of only the first pages.
    """

    text = re.sub(r"\n{3,}", "\n\n", (text or "").strip())

    if len(text) <= max_chars:
        return text

    part = max_chars // 3
    middle_start = (len(text) - part) // 2

    return (
        text[:part]
        + "\n\n[...]\n\n"
        + text[middle_start:middle_start + part]
        + "\n\n[...]\n\n"
        + text[-part:]
    )


def _require_text(text: str) -> None:
    if not text or not text.strip():
        raise LLMError("There is no study material to work with.")


def _clean_plain_text(text: str) -> str:
    """Remove Markdown the model sometimes adds even when told not to."""

    text = re.sub(r"```[a-zA-Z]*\n?", "", text)        # code fences
    text = text.replace("`", "")
    text = text.replace("**", "")
    text = re.sub(r"^\s{0,3}#{1,6}\s*", "", text, flags=re.MULTILINE)   # headings
    text = re.sub(r"^\s*[\*\u2022]\s+", "- ", text, flags=re.MULTILINE)  # * / bullets -> -
    text = re.sub(r"\n{3,}", "\n\n", text)

    return text.strip()


# ============================================================
# SUMMARY
# ============================================================

def generate_summary(text: str) -> str:
    _require_text(text)

    prompt = f"""
Summarize the following study material for a student.

Structure:
- Start with a 1-2 sentence overview of what the material is about.
- Then a line "Key points:" followed by the main ideas as short dash-points.
- If the material defines important terms, add a line "Important terms:"
  followed by "- term: simple meaning" lines.

Keep it clear and concise. Do not add facts that are not in the material.
{PLAIN_TEXT_RULE}

Study Material:

{_prepare_text(text)}
"""

    return _clean_plain_text(_generate(prompt, temperature=0.3, max_output_tokens=16384))


# ============================================================
# QUIZ
# ============================================================

DIFFICULTY_GUIDE = {
    "easy": (
        "Easy: direct recall of definitions, names and basic facts that are "
        "stated clearly in the material. Wrong options should be clearly different."
    ),
    "medium": (
        "Medium: understanding and explaining concepts, differences and "
        "purposes, not just word-for-word recall. Wrong options should be plausible."
    ),
    "hard": (
        "Hard: applying concepts to situations, comparing ideas, and multi-step "
        "reasoning. Wrong options must be convincing and close to the right answer."
    ),
}

_STOP_WORDS = {"of", "and", "in", "the", "to", "for", "vs", "a", "an", "on", "with"}


def _normalize_topic(topic: object) -> str:
    """
    'binary search trees ' -> 'Binary Search Trees'
    Keeps acronyms such as SQL / B-Tree untouched. Consistent names make the
    'Weak Topics' grouping in My Analysis accurate.
    """

    topic = re.sub(r"\s+", " ", str(topic or "")).strip(" .:-")

    if not topic:
        return "General"

    words = []
    for index, word in enumerate(topic.split(" ")):
        if any(ch.isupper() for ch in word[1:]):
            words.append(word)                                  # SQL, B-Tree, iOS
        elif index > 0 and word.lower() in _STOP_WORDS:
            words.append(word.lower())
        else:
            words.append(word[:1].upper() + word[1:])

    return " ".join(words)[:40]


def _strip_option_label(option: str) -> str:
    """'A) Paris' / 'b. Paris' -> 'Paris'"""
    return re.sub(r"^\(?[A-Da-d][\)\.:]\s+", "", option.strip())


def _clean_mcq(item: dict) -> Optional[dict]:
    raw_options = item.get("options")
    if not isinstance(raw_options, list):
        return None

    options: List[str] = []
    seen = set()
    for option in raw_options:
        value = _strip_option_label(str(option))
        key = value.lower()
        if value and key not in seen:
            seen.add(key)
            options.append(value)

    try:
        correct_index = int(item.get("correct_index"))
    except (TypeError, ValueError):
        return None

    raw_options_clean = [_strip_option_label(str(o)) for o in raw_options]
    if not 0 <= correct_index < len(raw_options_clean):
        return None

    correct_text = raw_options_clean[correct_index]

    if len(options) < 3 or correct_text.lower() not in seen:
        return None

    options = options[:4] if correct_text in options[:4] else options[:3] + [correct_text]

    # The AI likes putting the right answer first - shuffle it.
    random.shuffle(options)

    return {
        "type": "mcq",
        "options": options,
        "correct_index": options.index(correct_text),
    }


def _clean_fill_blank(item: dict) -> Optional[dict]:
    question = str(item.get("question", "")).strip()
    answer = str(item.get("correct_answer", "")).strip().strip(".")

    if not question or not answer or len(answer.split()) > 6:
        return None

    # normalise any blank style (___, _____, [blank]) to exactly "____"
    question = re.sub(r"_{2,}|\[\s*blank\s*\]|\.{4,}", "____", question, flags=re.IGNORECASE)

    if question.count("____") == 0:
        # the AI forgot the blank - blank out the answer if it appears in the sentence
        pattern = re.compile(re.escape(answer), re.IGNORECASE)
        if not pattern.search(question):
            return None
        question = pattern.sub("____", question, count=1)

    elif question.count("____") > 1:
        first = question.index("____") + 4
        question = question[:first] + question[first:].replace("____", "")

    return {
        "type": "fill_blank",
        "question": question,
        "correct_answer": answer,
    }


def _parse_quiz(raw: str, question_type: str) -> List[dict]:
    """Parse the model output and return only the valid, cleaned questions."""

    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)

    try:
        data = json.loads(cleaned)
    except json.JSONDecodeError:
        # last resort: grab the outermost [...] block
        match = re.search(r"\[.*\]", cleaned, flags=re.DOTALL)
        if not match:
            raise LLMError("The AI did not return valid quiz JSON.")
        try:
            data = json.loads(match.group(0))
        except json.JSONDecodeError:
            raise LLMError("The AI did not return valid quiz JSON.")

    if isinstance(data, dict):                       # {"questions": [...]}
        data = data.get("questions") or data.get("quiz") or []

    if not isinstance(data, list):
        raise LLMError("The AI returned an invalid quiz structure.")

    questions: List[dict] = []
    seen_questions = set()

    for item in data:
        if not isinstance(item, dict):
            continue

        question_text = str(item.get("question", "")).strip()
        kind = str(item.get("type", "")).strip().lower()

        if not question_text:
            continue

        if question_type == "mcq":
            kind = "mcq"
        elif question_type == "fill_blank":
            kind = "fill_blank"

        if kind == "mcq":
            fixed = _clean_mcq(item)
        elif kind == "fill_blank":
            fixed = _clean_fill_blank(item)
        else:
            fixed = None

        if not fixed:
            continue

        fixed.setdefault("question", question_text)

        key = re.sub(r"\W+", " ", fixed["question"].lower()).strip()
        if key in seen_questions:
            continue
        seen_questions.add(key)

        fixed["topic"] = _normalize_topic(item.get("topic"))
        fixed["explanation"] = str(item.get("explanation") or "").strip()

        questions.append(fixed)

    return questions


def _mix_questions(questions: List[dict], count: int, question_type: str) -> Optional[List[dict]]:
    """
    Trim to the requested count. For 'both' make sure both types survive
    the trim; return None if that is impossible so the caller can retry.
    """

    if len(questions) < count:
        return None

    if question_type != "both":
        return questions[:count]

    mcqs = [q for q in questions if q["type"] == "mcq"]
    blanks = [q for q in questions if q["type"] == "fill_blank"]

    if not mcqs or not blanks:
        return None

    want_mcq = min(len(mcqs), (count + 1) // 2)
    want_blank = min(len(blanks), count - want_mcq)
    want_mcq = min(len(mcqs), count - want_blank)

    chosen = mcqs[:want_mcq] + blanks[:want_blank]

    if len(chosen) < count:
        return None

    random.shuffle(chosen)
    return chosen


def generate_quiz(
    text: str,
    num_questions: int = 5,
    question_type: str = "mcq",
    difficulty: str = "medium",
) -> str:
    """
    Returns a JSON string: an array of exactly `num_questions` questions.

    MCQ:        {type, question, options[4], correct_index, topic, explanation}
    Fill blank: {type, question (with ____), correct_answer, topic, explanation}
    """

    _require_text(text)

    difficulty = difficulty if difficulty in DIFFICULTY_GUIDE else "medium"
    question_type = question_type if question_type in {"mcq", "fill_blank", "both"} else "mcq"

    # Ask for one spare question so a single bad one can be dropped
    # without having to regenerate the whole quiz.
    requested = num_questions + 1

    if question_type == "fill_blank":
        what = f'exactly {requested} fill-in-the-blank questions (every one with "type": "fill_blank")'
    elif question_type == "both":
        mcq_n = (requested + 1) // 2
        what = (
            f'exactly {requested} questions: {mcq_n} with "type": "mcq" and '
            f'{requested - mcq_n} with "type": "fill_blank"'
        )
    else:
        what = f'exactly {requested} multiple-choice questions (every one with "type": "mcq")'

    prompt = f"""
Create {what} from the study material below.

Difficulty - {DIFFICULTY_GUIDE[difficulty]}

Return ONLY a JSON array. No markdown, no text before or after it.

MCQ object:
{{"type": "mcq", "question": "...", "options": ["...", "...", "...", "..."],
  "correct_index": 0, "topic": "...", "explanation": "..."}}

Fill-in-the-blank object:
{{"type": "fill_blank", "question": "sentence containing one ____", "correct_answer": "...",
  "topic": "...", "explanation": "..."}}

Rules:
- MCQ: exactly 4 distinct options, only ONE clearly correct. "correct_index" is the
  0-based position (0-3) of the correct option. Do not write "A)", "B)" labels.
  Do not use "All of the above" or "None of the above".
- Fill-in-the-blank: exactly one blank written as "____". "correct_answer" is a single
  word or a short phrase (max 4 words), the exact term that fills the blank.
- Every question must be answerable from the material alone, test a different idea,
  and be written so that it makes sense without seeing the material.
- Spread the questions across the whole material, not just the beginning.
- "topic": a specific 2-4 word concept name (e.g. "Database Normalization",
  "Binary Search Trees"). Never "General". Use the same wording for the same concept.
- "explanation": 1-2 sentences saying why the correct answer is right.

Study Material:

{_prepare_text(text, MAX_QUIZ_CHARS)}
"""

    best_attempt = 0

    for attempt in range(1, QUIZ_MAX_ATTEMPTS + 1):
        try:
            raw = _generate(
                prompt,
                system=BASE_SYSTEM + " You output strictly valid JSON when asked for JSON.",
                temperature=0.5,
                max_output_tokens=16384,
                json_mode=True,
            )
            questions = _parse_quiz(raw, question_type)
        except LLMError as error:
            logger.warning("Quiz attempt %s/%s failed: %s", attempt, QUIZ_MAX_ATTEMPTS, error)
            continue

        best_attempt = max(best_attempt, len(questions))
        final = _mix_questions(questions, num_questions, question_type)

        if final:
            return json.dumps(final, ensure_ascii=False)

        logger.warning(
            "Quiz attempt %s/%s gave %s usable questions, wanted %s",
            attempt, QUIZ_MAX_ATTEMPTS, len(questions), num_questions,
        )

    raise LLMError(
        f"Could not build a valid {num_questions}-question quiz "
        f"(best attempt had {best_attempt} usable questions)."
    )


# ============================================================
# FLASHCARDS
# ============================================================

def generate_flashcards(text: str) -> str:
    """
    Returns plain text in the format the Flashcards page already parses:

        Front: question
        Back: answer

        Front: ...
    """

    _require_text(text)

    prompt = f"""
Create 10 flashcards from the study material below.

Rules:
- Each card tests ONE idea: a term, definition, concept, difference, or key fact.
- Fronts are short, clear questions or prompts. Backs are short, accurate answers
  (1-2 sentences).
- Cover the whole material and do not repeat ideas.
- {PLAIN_TEXT_RULE}

Use exactly this format, with a blank line between cards and nothing else:

Front: question
Back: answer

Study Material:

{_prepare_text(text)}
"""

    for attempt in range(2):
        result = _clean_plain_text(_generate(prompt, temperature=0.3, max_output_tokens=16384))

        if re.search(r"^Front:", result, flags=re.MULTILINE) and re.search(r"^Back:", result, flags=re.MULTILINE):
            return result

        logger.warning("Flashcards came back in the wrong format (attempt %s/2).", attempt + 1)

    return result


# ============================================================
# AI TUTOR
# ============================================================

def ask_tutor(text: str, question: str, history: Optional[list] = None) -> str:
    """
    `text`    the whole PDF (small files) or the most relevant excerpts (big files)
    `history` previous turns, oldest first: [{"role": "user" | "ai", "content": "..."}]
    """

    if not question or not question.strip():
        raise LLMError("Please ask a question.")

    conversation = ""
    if history:
        lines = []
        for turn in history[-TUTOR_HISTORY_TURNS:]:
            speaker = "Student" if turn.get("role") == "user" else "Tutor"
            content = str(turn.get("content", "")).strip()
            if content:
                lines.append(f"{speaker}: {content[:1500]}")
        if lines:
            conversation = "Conversation so far:\n" + "\n".join(lines) + "\n\n"

    system = (
        "You are StudyVerse AI Tutor, a patient, friendly teacher. "
        "You explain things simply and accurately and never make up facts."
    )

    prompt = f"""
The student's uploaded notes are below (for long PDFs these are the most relevant
excerpts, not the whole file).

Rules:
- If the answer is in the notes, answer from them and say it is from the uploaded notes.
- If it is not in the notes, answer from your own knowledge and clearly say it is
  general knowledge, not from the notes.
- Use the conversation so far to understand follow-up questions such as "explain more"
  or "give an example".
- Be simple and student-friendly. Give a short direct answer first, then a brief
  explanation or a small example only if it helps.
- If you are not sure, say so instead of guessing.
- {PLAIN_TEXT_RULE}

Uploaded notes:
{_prepare_text(text, TUTOR_MAX_INPUT_CHARS)}

{conversation}Student Question:
{question.strip()}
"""

    return _clean_plain_text(
        _generate(prompt, system=system, temperature=0.3, max_output_tokens=16384)
    )


# ============================================================
# INTERVIEW QUESTIONS
# ============================================================

def generate_interview_questions(text: str) -> str:
    _require_text(text)

    system = (
        "You are an experienced technical interviewer who asks fair, "
        "clear questions and gives model answers a candidate could actually say."
    )

    prompt = f"""
Based on the study material below, write 10 interview questions.

Order: questions 1-3 basic, questions 4-7 intermediate, questions 8-10 advanced.

For each question use exactly this layout:

Question 1 (Basic): the question
Expected answer: a clear model answer in 2-4 sentences

Rules:
- Questions must come from the material, not from unrelated topics.
- Mix definitions, "why" and "how" questions, comparisons, and practical scenarios.
- {PLAIN_TEXT_RULE}

Study Material:

{_prepare_text(text)}
"""

    return _clean_plain_text(
        _generate(prompt, system=system, temperature=0.4, max_output_tokens=16384)
    )


# ============================================================
# DEPRECATED - kept so an old quiz.py that still imports it does not crash
# ============================================================

def generate_recommendations(weak_topics: list, average_percentage: float) -> str:
    """Not used any more (My Analysis no longer shows AI recommendations)."""

    topics = ", ".join(weak_topics) if weak_topics else "no clearly weak topics"

    prompt = (
        f"A student's quiz average is {average_percentage:.0f}%. Weakest topics: {topics}. "
        f"Write 3 short, specific study tips, each line starting with a dash and a space. "
        f"Under 100 words. {PLAIN_TEXT_RULE}"
    )

    return _clean_plain_text(_generate(prompt, temperature=0.5, max_output_tokens=1024))