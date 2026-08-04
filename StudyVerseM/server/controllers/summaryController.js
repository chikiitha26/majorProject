const PDF = require("../models/PDF");
const { extractTextFromPDF } = require("../services/pdf/pdfService");
const { generateSummary } = require("../services/ai/geminiService");

const getSummary = async (req, res) => {
  try {
    const { pdfId } = req.body;

    const pdf = await PDF.findById(pdfId);

    if (!pdf) {
      return res.status(404).json({
        success: false,
        message: "PDF not found",
      });
    }

    const text = await extractTextFromPDF(pdf.storagePath);

    const summary = await generateSummary(text);

    res.json({
      success: true,
      summary,
    });
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  getSummary,
};