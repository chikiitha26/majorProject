const express = require("express");
const router = express.Router();

const upload = require("../middleware/uploadMiddleware");

const {
  uploadPDF,
  getAllPDFs,
  deletePDF,
  getLabels,
  createLabel,
  deleteLabel,
  addLabelToPDF,
  removeLabelFromPDF,
} = require("../controllers/pdfController");

// =======================
// PDF Routes
// =======================

// Upload PDF
router.post("/upload", upload.single("file"), uploadPDF);

// Get all PDFs
router.get("/", getAllPDFs);

// Delete PDF
router.delete("/:id", deletePDF);

// =======================
// Label Routes
// =======================

// Get all labels
router.get("/labels", getLabels);

// Create a new label
router.post("/labels", createLabel);

// Delete a label
router.delete("/labels/:id", deleteLabel);

// Add a label to a PDF
router.post("/:id/labels", addLabelToPDF);

// Remove a label from a PDF
router.delete("/:id/labels/:labelId", removeLabelFromPDF);

module.exports = router;