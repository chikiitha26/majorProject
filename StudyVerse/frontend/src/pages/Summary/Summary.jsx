import React, { useEffect, useState } from "react";
import { FaFileAlt, FaFilePdf, FaMagic, FaCopy, FaCheck } from "react-icons/fa";
import { getPDFs, generateSummary } from "../../services/api";
import { cleanAIText } from "../../utils/cleanText";
import "./Summary.css";

export default function Summary() {
  const [pdfs, setPdfs] = useState([]);
  const [pdfsLoading, setPdfsLoading] = useState(true);
  const [selectedPdfId, setSelectedPdfId] = useState("");

  const [summary, setSummary] = useState("");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadPDFs();
  }, []);

  async function loadPDFs() {
    setPdfsLoading(true);
    try {
      const data = await getPDFs();
      setPdfs(data);
    } catch (err) {
      console.error(err);
      setError("Failed to load your PDFs. Please refresh and try again.");
    } finally {
      setPdfsLoading(false);
    }
  }

  const selectedPdf = pdfs.find((p) => String(p.id) === String(selectedPdfId));

  function handleSelectPdf(e) {
    setSelectedPdfId(e.target.value);
    setSummary("");
    setError(null);
    setCopied(false);
  }

  async function handleGenerate() {
    if (!selectedPdf || generating) return;

    setGenerating(true);
    setError(null);
    setSummary("");

    try {
      const result = await generateSummary(selectedPdf.storage_path);

      if (!result || !result.summary) {
        throw new Error("No summary was returned. Please try again.");
      }

      setSummary(cleanAIText(result.summary));
    } catch (err) {
      console.error(err);
      setError("Failed to generate summary. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error(err);
    }
  }

  return (
    <div className="summary-container">
      <div className="summary-card">
        <div className="summary-header">
          <div className="summary-title">
            <FaFileAlt className="summary-title-icon" />
            <div>
              <h2>Summary</h2>
              <p>Generate an AI summary of any of your uploaded PDFs.</p>
            </div>
          </div>

          <div className="summary-pdf-select">
            <FaFilePdf className="select-icon" />
            <select
              value={selectedPdfId}
              onChange={handleSelectPdf}
              disabled={pdfsLoading || pdfs.length === 0}
            >
              <option value="" disabled>
                {pdfsLoading
                  ? "Loading PDFs..."
                  : pdfs.length === 0
                  ? "No PDFs uploaded yet"
                  : "Select a PDF"}
              </option>
              {pdfs.map((pdf) => (
                <option key={pdf.id} value={pdf.id}>
                  {pdf.filename}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!selectedPdf ? (
          <div className="summary-empty">
            <FaFilePdf className="summary-empty-icon" />
            <p>Select a PDF above to generate a summary.</p>
          </div>
        ) : (
          <div className="summary-body">
            <button
              type="button"
              className="summary-generate-btn"
              onClick={handleGenerate}
              disabled={generating}
            >
              <FaMagic />
              {generating ? "Generating..." : summary ? "Regenerate Summary" : "Generate Summary"}
            </button>

            {error && <div className="summary-error-banner">{error}</div>}

            {generating && (
              <div className="summary-loading">
                <div className="summary-spinner" />
                <p>Reading "{selectedPdf.filename}" and summarizing...</p>
              </div>
            )}

            {!generating && summary && (
              <div className="summary-result">
                <div className="summary-result-header">
                  <span>Summary of "{selectedPdf.filename}"</span>
                  <button type="button" className="summary-copy-btn" onClick={handleCopy}>
                    {copied ? <FaCheck /> : <FaCopy />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
                <div className="summary-text">{summary}</div>
              </div>
            )}

            {!generating && !summary && !error && (
              <div className="summary-empty">
                <FaMagic className="summary-empty-icon" />
                <p>Click "Generate Summary" to get started.</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}