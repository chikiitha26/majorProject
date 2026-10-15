/*
  Turns AI text (which often contains Markdown such as  # Heading,  **bold**,
  * bullet,  `code`) into clean, readable plain text -- no #, *, ` symbols.

    cleanAIText("## Title\n* **Deadlock**: waiting forever")
      ->  "Title\n• Deadlock: waiting forever"
*/

export function cleanAIText(input) {
  if (typeof input !== "string") return input ?? "";

  let text = input.replace(/\r\n?/g, "\n");

  // Code fences: drop the ``` lines, keep the code
  text = text.replace(/^[ \t]*```[^\n]*\n?/gm, "");

  // Horizontal rules (---, ***, ___, * * *)
  text = text.replace(/^[ \t]*([-*_])([ \t]*\1){2,}[ \t]*$/gm, "");

  // Headings:  ## Title  ->  Title
  text = text.replace(/^[ \t]{0,3}#{1,6}[ \t]*/gm, "").replace(/[ \t]+#{1,6}[ \t]*$/gm, "");

  // Block quotes
  text = text.replace(/^[ \t]*>[ \t]?/gm, "");

  // Tables: remove the |---|---| line, turn | a | b | into  a – b
  text = text.replace(/^[ \t]*\|?[ \t]*:?-{2,}:?[ \t]*(\|[ \t]*:?-{2,}:?[ \t]*)*\|?[ \t]*$/gm, (m) =>
    m.includes("|") ? "\u0000SEP" : m
  );
  text = text.replace(/^[ \t]*\|(.+?)\|?[ \t]*$/gm, (_, row) =>
    row
      .split("|")
      .map((c) => c.trim())
      .filter(Boolean)
      .join(" – ")
  );

  text = text.replace(/\u0000SEP\n?/g, "");

  // Links:  [text](url)  ->  text (url)
  text = text.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, "$1 ($2)");

  // Bold / bold-italic:  **text**  ***text***
  text = text.replace(/\*{2,3}([^\n]+?)\*{2,3}/g, "$1");

  // Italic:  *text*   (not touched: 2 * 3, snake_case, or fill-in-blank ____)
  text = text.replace(/(^|[^\w*])\*([^\s*][^*\n]*?)\*(?=[^\w*]|$)/g, "$1$2");

  // Inline code
  text = text.replace(/`([^`\n]*)`/g, "$1").replace(/`/g, "");

  // Bullets:  * item / - item / + item  ->  • item   (indentation kept)
  text = text.replace(/^([ \t]*)[*+-][ \t]+/gm, "$1• ");

  // Anything left over from unbalanced markers
  text = text.replace(/\*{2,}/g, "");

  // Tidy spacing
  text = text
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

// Clean every text field of one quiz question returned by the AI.
export function cleanQuizQuestion(q) {
  if (!q || typeof q !== "object") return q;

  const cleaned = { ...q };
  ["question", "explanation", "topic", "correct_answer"].forEach((key) => {
    if (typeof cleaned[key] === "string") cleaned[key] = cleanAIText(cleaned[key]);
  });
  if (Array.isArray(cleaned.options)) {
    cleaned.options = cleaned.options.map((o) => (typeof o === "string" ? cleanAIText(o) : o));
  }
  return cleaned;
}
