const PDF = require("../models/PDF");
const Label = require("../models/Label");

const {
  extractTextFromPDF,
  chunkText,
} = require("../services/pdf/pdfService");

// =======================
// Upload PDF
// =======================
const uploadPDF = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a PDF file.",
      });
    }

    // Extract text
    const extractedText = await extractTextFromPDF(req.file.path);

    // Split into chunks
    const chunks = chunkText(extractedText);

    // Save PDF
    const pdf = await PDF.create({
      filename: req.file.originalname,
      storagePath: req.file.path,
      size: req.file.size,
      labels: [],
    });

    res.status(201).json({
  success: true,
  message: "PDF uploaded successfully.",
  pdf: {
    _id: pdf._id,
    filename: pdf.filename,
    storagePath: pdf.storagePath,
    size: pdf.size,
    labels: [],
    createdAt: pdf.createdAt,
    updatedAt: pdf.updatedAt,
  },
  totalChunks: chunks.length,
  extractedText,
});
  } catch (error) {
    console.error(error);

    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Get All PDFs
// =======================
const getAllPDFs = async (req, res) => {
  try {
    const pdfs = await PDF.find()
      .populate("labels")
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      count: pdfs.length,
      pdfs,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Delete PDF
// =======================
const deletePDF = async (req, res) => {
  try {
    const pdf = await PDF.findById(req.params.id);

    if (!pdf) {
      return res.status(404).json({
        success: false,
        message: "PDF not found",
      });
    }

    await PDF.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: "PDF deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Get Labels
// =======================
const getLabels = async (req, res) => {
  try {
    const labels = await Label.find().sort({ name: 1 });
    res.json(labels);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Create Label
// =======================
const createLabel = async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: "Label name is required",
      });
    }

    const existing = await Label.findOne({
      name: name.trim(),
    });

    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Label already exists",
      });
    }

    const label = await Label.create({
      name: name.trim(),
    });

    res.status(201).json(label);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Delete Label
// =======================
const deleteLabel = async (req, res) => {
  try {
    const { id } = req.params;

    await Label.findByIdAndDelete(id);

    await PDF.updateMany(
      {},
      {
        $pull: {
          labels: id,
        },
      }
    );

    res.json({
      success: true,
      message: "Label deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Add Label To PDF
// =======================
const addLabelToPDF = async (req, res) => {
  try {
    const { id } = req.params;
    const { label_id } = req.body;

    const pdf = await PDF.findByIdAndUpdate(
      id,
      {
        $addToSet: {
          labels: label_id,
        },
      },
      {
        new: true,
      }
    ).populate("labels");

    res.json(pdf);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// =======================
// Remove Label From PDF
// =======================
const removeLabelFromPDF = async (req, res) => {
  try {
    const { id, labelId } = req.params;

    const pdf = await PDF.findByIdAndUpdate(
      id,
      {
        $pull: {
          labels: labelId,
        },
      },
      {
        new: true,
      }
    ).populate("labels");

    res.json(pdf);
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

module.exports = {
  uploadPDF,
  getAllPDFs,
  deletePDF,
  getLabels,
  createLabel,
  deleteLabel,
  addLabelToPDF,
  removeLabelFromPDF,
};