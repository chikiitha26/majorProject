import React, { useRef } from "react";
import { FaCloudUploadAlt } from "react-icons/fa";

export default function UploadPDFCard({ onUpload }) {
  const fileInputRef = useRef(null);

  const handleBrowse = () => {
    fileInputRef.current.click();
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];

    if (!file) return;

    if (file.type !== "application/pdf") {
      alert("Please select a PDF file.");
      return;
    }

    onUpload(file);
  };

  return (
    <section className="upload-card">
      <FaCloudUploadAlt className="upload-icon" />

      <h2>Upload PDF</h2>

      <p>Drag & Drop your PDF here or click below to browse.</p>

      <button onClick={handleBrowse}>
        Browse PDF
      </button>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf"
        style={{ display: "none" }}
        onChange={handleFileChange}
      />
    </section>
  );
}