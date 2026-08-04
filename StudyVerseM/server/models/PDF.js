const mongoose = require("mongoose");

const pdfSchema = new mongoose.Schema(
  {
    filename: {
      type: String,
      required: true,
    },
    storagePath: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    labels: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Label",
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("PDF", pdfSchema);