const fs = require("fs");
const pdfParse = require("pdf-parse");

// Extract text from uploaded PDF
async function extractTextFromPDF(filePath) {
  try {
    const dataBuffer = fs.readFileSync(filePath);

    const data = await pdfParse(dataBuffer);

    return data.text;
  } catch (error) {
    console.error("PDF Extraction Error:", error);
    throw error;
  }
}

// Split extracted text into chunks
function chunkText(text, chunkSize = 1000) {
  const chunks = [];

  for (let i = 0; i < text.length; i += chunkSize) {
    chunks.push(text.slice(i, i + chunkSize));
  }

  return chunks;
}

module.exports = {
  extractTextFromPDF,
  chunkText,
};