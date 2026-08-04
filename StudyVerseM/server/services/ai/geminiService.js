const { GoogleGenAI } = require("@google/genai");
require("dotenv").config();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
});

// ---------------- Generic Gemini Call ----------------

async function generate(prompt) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
    });

    return response.text;
  } catch (error) {
    console.error("Gemini Error:", error);
    throw error;
  }
}

// ---------------- Summary ----------------

async function generateSummary(text) {
  const prompt = `
Summarize the following study material in simple points.

${text}
`;

  return await generate(prompt);
}

// ---------------- Quiz ----------------

async function generateQuiz(
  text,
  numQuestions = 5,
  questionType = "mcq",
  difficulty = "medium"
) {
  const schemaInstructions = `
Return ONLY valid JSON — no markdown code fences, no explanations.

The output must be a JSON array.

MCQ:

{
"type":"mcq",
"question":"string",
"options":["","","",""],
"correct_index":0,
"topic":"string",
"explanation":"string"
}

Fill Blank:

{
"type":"fill_blank",
"question":"____",
"correct_answer":"string",
"topic":"string",
"explanation":"string"
}

Rules

- MCQ must contain exactly 4 options.
- correct_index must be 0-3.
- Fill blank must contain one ____.
- Return raw JSON only.
`;

  let instruction = "";

  if (questionType === "fill_blank") {
    instruction = `Generate exactly ${numQuestions} fill-in-the-blank questions with ${difficulty} difficulty.`;
  } else if (questionType === "both") {
    instruction = `Generate exactly ${numQuestions} questions with both MCQ and Fill Blank types at ${difficulty} difficulty.`;
  } else {
    instruction = `Generate exactly ${numQuestions} MCQ questions with ${difficulty} difficulty.`;
  }

  const prompt = `
You are an expert teacher.

${instruction}

${schemaInstructions}

Study Material:

${text}
`;

  return await generate(prompt);
}

// ---------------- Flashcards ----------------

async function generateFlashcards(text) {
  const prompt = `
You are an expert teacher.

Generate 10 flashcards.

Format

Front: Question

Back: Answer

Study Material:

${text}
`;

  return await generate(prompt);
}

// ---------------- Tutor ----------------

async function askTutor(text, question) {
  const prompt = `
You are StudyVerse AI Tutor.

Use the uploaded PDF as your primary source.

If the answer exists in the PDF:
- Answer from the PDF.
- Mention it came from the uploaded notes.

If the answer does not exist:
- Answer using your own knowledge.
- Mention it is based on general knowledge.

Uploaded PDF:

${text}

Student Question:

${question}
`;

  return await generate(prompt);
}

// ---------------- Interview ----------------

async function generateInterviewQuestions(text) {
  const prompt = `
You are an experienced technical interviewer.

Generate:

- 10 interview questions
- Beginner to Advanced
- Include expected answer after each question

Study Material:

${text}
`;

  return await generate(prompt);
}

// ---------------- Recommendations ----------------

async function generateRecommendations(
  weakTopics,
  averagePercentage
) {
  const topics =
    weakTopics.length > 0
      ? weakTopics.join(", ")
      : "No weak topics.";

  const prompt = `
You are a supportive academic coach.

Overall Score:

${averagePercentage}%

Weak Topics:

${topics}

Write 3-4 short actionable recommendations.

Maximum 120 words.

Return only bullet points.
`;

  return await generate(prompt);
}

module.exports = {
  generateSummary,
  generateQuiz,
  generateFlashcards,
  askTutor,
  generateInterviewQuestions,
  generateRecommendations,
};