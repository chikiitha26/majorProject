import React from "react";
import { FaQuoteLeft } from "react-icons/fa";

export default function WelcomeBanner({ quote }) {
  return (
    <section className="welcome">
      <h1>👋 Welcome Back!</h1>
      <p>
        Upload your study material and let AI generate summaries, quizzes,
        flashcards and much more.
      </p>

      <div className="quote-of-day">
        <FaQuoteLeft className="quote-icon" />
        <div>
          <p className="quote-text">{quote.text}</p>
          <p className="quote-author">— {quote.author}</p>
        </div>
      </div>
    </section>
  );
}