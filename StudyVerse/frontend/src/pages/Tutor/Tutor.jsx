import React, { useEffect, useRef, useState } from "react";
import { FaRobot, FaUser, FaPaperPlane, FaFilePdf } from "react-icons/fa";
import { getPDFs, askTutor } from "../../services/api";
import { cleanAIText } from "../../utils/cleanText";
import "./Tutor.css";

export default function Tutor() {
  const [pdfs, setPdfs] = useState([]);
  const [pdfsLoading, setPdfsLoading] = useState(true);
  const [selectedPdfId, setSelectedPdfId] = useState("");

  const [messages, setMessages] = useState([]); // [{ role: "user" | "ai", content }]
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    loadPDFs();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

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

  async function handleAsk() {
    const trimmed = question.trim();
    if (!trimmed || !selectedPdf || asking) return;

    // Send the last few real turns so the tutor understands follow-ups.
    const history = messages
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }));

    const userMessage = { role: "user", content: trimmed };
    setMessages((prev) => [...prev, userMessage]);
    setQuestion("");
    setAsking(true);
    setError(null);

    try {
      const result = await askTutor(selectedPdf.storage_path, trimmed, history);

      if (!result || !result.answer) {
        throw new Error("The tutor didn't return an answer. Please try again.");
      }

      setMessages((prev) => [...prev, { role: "ai", content: cleanAIText(result.answer) }]);
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        { role: "ai", content: "Sorry, something went wrong answering that. Please try again.", isError: true },
      ]);
      setError("Failed to get an answer from the tutor.");
    } finally {
      setAsking(false);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleAsk();
    }
  }

  // Reset the conversation whenever the selected PDF changes, since the
  // tutor's context is tied to one document at a time.
  function handleSelectPdf(e) {
    setSelectedPdfId(e.target.value);
    setMessages([]);
    setError(null);
  }

  return (
    <div className="tutor-container">
      <div className="tutor-card">
        <div className="tutor-header">
          <div className="tutor-title">
            <FaRobot className="tutor-title-icon" />
            <div>
              <h2>AI Tutor</h2>
              <p>Ask questions about any of your uploaded PDFs.</p>
            </div>
          </div>

          <div className="tutor-pdf-select">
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
          <div className="tutor-empty">
            <FaFilePdf className="tutor-empty-icon" />
            <p>Select a PDF above to start asking questions.</p>
          </div>
        ) : (
          <>
            <div className="tutor-messages">
              {messages.length === 0 && (
                <div className="tutor-empty">
                  <FaRobot className="tutor-empty-icon" />
                  <p>Ask anything about "{selectedPdf.filename}" to get started.</p>
                </div>
              )}

              {messages.map((msg, i) => (
                <div
                  key={i}
                  className={`tutor-message ${msg.role === "user" ? "user" : "ai"}${msg.isError ? " error" : ""}`}
                >
                  <div className="tutor-message-icon">
                    {msg.role === "user" ? <FaUser /> : <FaRobot />}
                  </div>
                  <div className="tutor-message-content">{msg.content}</div>
                </div>
              ))}

              {asking && (
                <div className="tutor-message ai">
                  <div className="tutor-message-icon">
                    <FaRobot />
                  </div>
                  <div className="tutor-message-content typing">
                    Thinking...
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            <div className="tutor-input-bar">
              <textarea
                placeholder="Ask a question about this PDF..."
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={2}
                disabled={asking}
              />
              <button
                type="button"
                className="tutor-send"
                onClick={handleAsk}
                disabled={asking || !question.trim()}
                title="Send"
              >
                <FaPaperPlane />
              </button>
            </div>

            {error && <div className="tutor-error-banner">{error}</div>}
          </>
        )}
      </div>
    </div>
  );
}