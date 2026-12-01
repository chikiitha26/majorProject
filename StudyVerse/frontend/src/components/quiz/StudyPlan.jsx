import React from "react";
import { FaYoutube, FaFilePdf, FaBookOpen, FaCheckCircle } from "react-icons/fa";
import "./StudyPlan.css";

const LEVEL_LABEL = { high: "High priority", medium: "Medium priority", low: "Low priority" };

function formatPages(pages) {
  if (!pages || pages.length === 0) return null;
  return pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pages.join(", ")}`;
}

export default function StudyPlan({ plan }) {
  if (!plan) return null;

  const topics = plan.topics || [];
  const strong = plan.strong_topics || [];

  return (
    <div className="study-plan">
      <div className="study-plan-head">
        <h4>Your Study Plan</h4>
        <p>{plan.summary}</p>
      </div>

      {topics.length === 0 && (
        <div className="study-plan-clear">
          <FaCheckCircle /> Nothing to fix from this quiz.
        </div>
      )}

      {topics.map((t) => (
        <div key={t.topic} className={`study-topic ${t.priority_level}`}>
          <div className="study-topic-top">
            <span className="study-topic-name">{t.topic}</span>
            <span className={`study-badge ${t.priority_level}`}>
              {LEVEL_LABEL[t.priority_level] || "Focus"}
            </span>
          </div>

          <p className="study-topic-meta">
            {t.accuracy}% correct ({t.attempts - t.wrong}/{t.attempts})
          </p>

          <p className="study-topic-why">{t.why}</p>

          {t.focus_on?.length > 0 && (
            <ul className="study-focus">
              {t.focus_on.map((point, i) => (
                <li key={i}>{point}</li>
              ))}
            </ul>
          )}

          {t.pdf_refs?.length > 0 && (
            <div className="study-pdf-refs">
              <div className="study-pdf-refs-title">
                <FaBookOpen /> Revise in your PDF
              </div>
              {t.pdf_refs.map((ref, i) => (
                <p key={i} className="study-pdf-ref">
                  {formatPages(ref.pages) && <strong>{formatPages(ref.pages)}: </strong>}
                  {ref.excerpt}…
                </p>
              ))}
            </div>
          )}

          <div className="study-resources">
            {t.resources?.map((r) => (
              <a
                key={r.type}
                href={r.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`study-resource ${r.type}`}
                title={r.query}
              >
                {r.type === "youtube" ? <FaYoutube /> : <FaFilePdf />} {r.label}
              </a>
            ))}
          </div>
        </div>
      ))}

      {strong.length > 0 && (
        <p className="study-strong">
          Strong topics: {strong.map((s) => s.topic).join(", ")}
        </p>
      )}
    </div>
  );
}
