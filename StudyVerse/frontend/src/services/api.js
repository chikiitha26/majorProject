import { supabase } from "../supabaseClient";

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const DEFAULT_TIMEOUT = 30000;
const AI_TIMEOUT = 120000;


// ============================================================
// API ERROR
// ============================================================

class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}


// ============================================================
// COMMON REQUEST HELPER
// ============================================================

async function request(
  endpoint,
  {
    method = "GET",
    body = undefined,
    headers = {},
    timeout = DEFAULT_TIMEOUT,
  } = {}
) {
  const controller = new AbortController();

  const timeoutId = setTimeout(() => {
    controller.abort();
  }, timeout);

  try {
    // Identify the logged-in user to the backend. getSession() also
    // refreshes the token if it is about to expire. The backend verifies
    // this token -- it never trusts a username sent by the browser.
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const authHeaders = session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : {};

    const response = await fetch(
      `${BASE_URL}${endpoint}`,
      {
        method,
        headers: { ...headers, ...authHeaders },
        body,
        signal: controller.signal,
      }
    );

    const contentType =
      response.headers.get("content-type") || "";

    const isJson =
      contentType.includes("application/json");

    const data = isJson
      ? await response.json().catch(() => null)
      : await response.text().catch(() => "");

    if (!response.ok) {
      let message =
        `Request failed with status ${response.status}.`;

      if (
        data &&
        typeof data === "object" &&
        data.detail
      ) {
        message = data.detail;
      } else if (typeof data === "string" && data) {
        message = data;
      }

      throw new ApiError(
        message,
        response.status
      );
    }

    return data;

  } catch (error) {

    if (error.name === "AbortError") {
      throw new ApiError(
        "The request took too long. Please try again."
      );
    }

    if (error instanceof ApiError) {
      throw error;
    }

    console.error("API REQUEST ERROR:", error);

    throw new ApiError(
      "Unable to connect to the StudyVerse server. " +
      "Please make sure the backend is running."
    );

  } finally {
    clearTimeout(timeoutId);
  }
}


// ============================================================
// PDF
// ============================================================

// Upload PDF
export async function uploadPDF(file) {
  const formData = new FormData();
  formData.append("file", file);

  return request("/pdf/upload", {
    method: "POST",
    body: formData,
    timeout: 120000,
  });
}


// Get all PDFs
export async function getPDFs() {
  return request("/pdf/");
}


// Delete PDF
export async function deletePDF(id) {
  return request(`/pdf/${id}`, {
    method: "DELETE",
  });
}


// Get temporary download link
export async function getPDFDownloadUrl(id) {
  return request(`/pdf/${id}/download`);
}


// ============================================================
// LABELS
// ============================================================

// Get all labels
export async function getLabels() {
  return request("/pdf/labels");
}


// Create label
export async function createLabel(name) {
  return request("/pdf/labels", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: name.trim(),
    }),
  });
}


// Delete label everywhere
export async function deleteLabel(labelId) {
  return request(`/pdf/labels/${labelId}`, {
    method: "DELETE",
  });
}


// Attach label to PDF
export async function addLabelToPDF(
  pdfId,
  labelId
) {
  return request(`/pdf/${pdfId}/labels`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      label_id: labelId,
    }),
  });
}


// Remove label from PDF
export async function removeLabelFromPDF(
  pdfId,
  labelId
) {
  return request(
    `/pdf/${pdfId}/labels/${labelId}`,
    {
      method: "DELETE",
    }
  );
}


// ============================================================
// SUMMARY
// ============================================================

export async function generateSummary(
  storagePath
) {
  const params = new URLSearchParams({
    storage_path: storagePath,
  });

  return request(
    `/summary/?${params.toString()}`,
    {
      method: "POST",
      timeout: AI_TIMEOUT,
    }
  );
}


// ============================================================
// QUIZ
// ============================================================

export async function generateQuiz(
  storagePath,
  numQuestions = 5,
  questionType = "mcq",
  difficulty = "medium"
) {
  const body = {
    storage_path: storagePath,
    num_questions: numQuestions,
    question_type: questionType,
    difficulty,
  };

  return request("/quiz/generate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    timeout: AI_TIMEOUT,
  });
}


// Save completed quiz session
export async function saveQuizSession(
  payload
) {
  return request("/quiz/sessions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    timeout: 30000,
  });
}


// Get all quiz sessions
export async function getQuizSessions() {
  return request("/quiz/sessions");
}


// Get answers for one session
export async function getSessionAnswers(
  sessionId
) {
  return request(
    `/quiz/sessions/${sessionId}/answers`
  );
}


// Delete quiz session
export async function deleteQuizSession(id) {
  return request(
    `/quiz/sessions/${id}`,
    {
      method: "DELETE",
    }
  );
}


// Get quiz analytics
export async function getQuizAnalytics(
  pdfId = null
) {
  const params = new URLSearchParams();

  if (pdfId !== null && pdfId !== undefined) {
    params.set(
      "pdf_id",
      String(pdfId)
    );
  }

  const query = params.toString();

  return request(
    `/quiz/analytics${query ? `?${query}` : ""}`
  );
}


// ============================================================
// FLASHCARDS
// ============================================================

export async function generateFlashcards(
  storagePath
) {
  const params = new URLSearchParams({
    storage_path: storagePath,
  });

  return request(
    `/flashcards/generate?${params.toString()}`,
    {
      method: "POST",
      timeout: AI_TIMEOUT,
    }
  );
}


// ============================================================
// AI TUTOR
// ============================================================

export async function askTutor(
  storagePath,
  question
) {
  return request("/tutor/ask", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      storage_path: storagePath,
      question: question.trim(),
    }),
    timeout: AI_TIMEOUT,
  });
}


// ============================================================
// MOCK INTERVIEW
// ============================================================

export async function generateInterview(
  storagePath
) {
  const params = new URLSearchParams({
    storage_path: storagePath,
  });

  return request(
    `/interview/generate?${params.toString()}`,
    {
      method: "POST",
      timeout: AI_TIMEOUT,
    }
  );
}


// ============================================================
// AI ACTIVITY (logged by the backend, per user)
// ============================================================

export async function getActivity(limit = 20) {
  return request(`/activity/?limit=${limit}`);
}


// ============================================================
// TO-DO LIST (saved per user in the database)
// ============================================================

const JSON_HEADERS = { "Content-Type": "application/json" };

// today: the user's LOCAL date (YYYY-MM-DD). Returns { today: [...], pending: [...] }
export async function getTodos(today) {
  return request(`/todos/?today=${encodeURIComponent(today)}`);
}

export async function createTodo(text, priority = "medium", today) {
  return request("/todos/", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ text: text.trim(), priority, today }),
  });
}

// changes: any of { text, done, priority }
export async function updateTodo(id, changes) {
  return request(`/todos/${id}`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify(changes),
  });
}

export async function deleteTodo(id) {
  return request(`/todos/${id}`, { method: "DELETE" });
}

// ids: every todo id, in the new order
export async function reorderTodos(ids) {
  return request("/todos/reorder", {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify({ ids }),
  });
}

// Hybrid study plan (performance-based + content-based) for a finished quiz
export async function getQuizRecommendations(payload) {
  return request("/quiz/recommendations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    timeout: AI_TIMEOUT,
  });
}
