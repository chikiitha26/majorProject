const BASE_URL = "http://localhost:5000/api";

// Upload PDF
export async function uploadPDF(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${BASE_URL}/pdf/upload`, {
    method: "POST",
    body: formData,
  });

  return response.json();
}

// Get all PDFs
export async function getPDFs() {
  const response = await fetch(`${BASE_URL}/pdf/`);

  if (!response.ok) {
    throw new Error("Failed to fetch PDFs");
  }

  return response.json();
}

// Delete PDF
export async function deletePDF(id) {
  const response = await fetch(`${BASE_URL}/pdf/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to delete PDF");
  }

  // Some backends return 204 No Content on delete — guard against
  // trying to parse an empty body as JSON.
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

// Get a temporary download link for a PDF
export async function getPDFDownloadUrl(id) {
  const response = await fetch(`${BASE_URL}/pdf/${id}/download`);

  if (!response.ok) {
    throw new Error("Failed to get download link");
  }

  return response.json(); // { url, filename }
}

// ---------------- Labels ----------------

// Get all labels
export async function getLabels() {
  const response = await fetch(`${BASE_URL}/pdf/labels`);

  if (!response.ok) {
    throw new Error("Failed to fetch labels");
  }

  return response.json();
}

// Create a new label
export async function createLabel(name) {
  const response = await fetch(`${BASE_URL}/pdf/labels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to create label");
  }

  return response.json();
}

// Delete a label everywhere
export async function deleteLabel(labelId) {
  const response = await fetch(`${BASE_URL}/pdf/labels/${labelId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to delete label");
  }

  return response.json();
}

// Attach a label to a PDF
export async function addLabelToPDF(pdfId, labelId) {
  const response = await fetch(`${BASE_URL}/pdf/${pdfId}/labels`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label_id: labelId }),
  });

  if (!response.ok) {
    throw new Error("Failed to add label to PDF");
  }

  return response.json();
}

// Remove a label from a single PDF
export async function removeLabelFromPDF(pdfId, labelId) {
  const response = await fetch(`${BASE_URL}/pdf/${pdfId}/labels/${labelId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to remove label from PDF");
  }

  return response.json();
}

// Summary
export async function generateSummary(storagePath) {
  const response = await fetch(
    `${BASE_URL}/summary/?storage_path=${storagePath}`,
    {
      method: "POST",
    }
  );

  return response.json();
}

// Quiz
export async function generateQuiz(storagePath, numQuestions = 5, questionType = "mcq", difficulty = "medium") {
  const response = await fetch(
    `${BASE_URL}/quiz/generate?storage_path=${storagePath}&num_questions=${numQuestions}&question_type=${questionType}&difficulty=${difficulty}`,
    {
      method: "POST",
    }
  );

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to generate quiz");
  }

  return response.json();
}

// Save a completed quiz session (with its full per-question breakdown)
export async function saveQuizSession(payload) {
  const response = await fetch(`${BASE_URL}/quiz/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || "Failed to save session");
  }

  return response.json();
}

// Get all saved quiz sessions (for the "My Analysis" sidebar section)
export async function getQuizSessions() {
  const response = await fetch(`${BASE_URL}/quiz/sessions`);

  if (!response.ok) {
    throw new Error("Failed to load sessions");
  }

  return response.json();
}

// Get the per-question answers for one saved session (used for "retake incorrect only")
export async function getSessionAnswers(sessionId) {
  const response = await fetch(`${BASE_URL}/quiz/sessions/${sessionId}/answers`);

  if (!response.ok) {
    throw new Error("Failed to load session answers");
  }

  return response.json();
}

// Delete a saved session
export async function deleteQuizSession(id) {
  const response = await fetch(`${BASE_URL}/quiz/sessions/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    throw new Error("Failed to delete session");
  }

  return response.json();
}

// Aggregate analytics: average score, weak topics, trend, AI recommendations
// Pass a pdfId to scope everything to just that PDF's quiz history.
export async function getQuizAnalytics(pdfId = null) {
  const url = pdfId
    ? `${BASE_URL}/quiz/analytics?pdf_id=${pdfId}`
    : `${BASE_URL}/quiz/analytics`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Failed to load analytics");
  }

  return response.json();
}

// Flashcards
export async function generateFlashcards(storagePath) {
  const response = await fetch(
    `${BASE_URL}/flashcards/generate?storage_path=${storagePath}`,
    {
      method: "POST",
    }
  );

  return response.json();
}

// Tutor
export async function askTutor(storagePath, question) {
  const response = await fetch(`${BASE_URL}/tutor/ask`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      storage_path: storagePath,
      question,
    }),
  });

  return response.json();
}

// Interview
export async function generateInterview(storagePath) {
  const response = await fetch(
    `${BASE_URL}/interview/generate?storage_path=${storagePath}`,
    {
      method: "POST",
    }
  );

  return response.json();
}