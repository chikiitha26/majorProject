"""
Pick the parts of a PDF that are relevant to a question.

Sending a whole PDF to the AI for every question is slow and wasteful (and
breaks on big PDFs). Instead we split the text into chunks, score each chunk
against the question with BM25 (a standard keyword-relevance formula), and
send only the best few chunks.

No extra libraries or embeddings needed.
"""

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import List

# Small PDFs are cheap to send whole, and whole text is always the most accurate.
FULL_TEXT_LIMIT = 15_000      # characters
CONTEXT_BUDGET = 10_000       # characters of excerpts sent for bigger PDFs
CHUNK_SIZE = 1_200
MAX_CHUNKS = 8

_STOPWORDS = frozenset("""
a an and are as at be but by can do does for from had has have how i if in into is it
its me my of on or our so than that the their them then there these they this to was
we were what when where which who whom why will with you your about explain tell give
please define describe mean means
""".split())

_WORD_RE = re.compile(r"[a-z0-9]+")


def tokenize(text: str) -> List[str]:
    return [w for w in _WORD_RE.findall(text.lower()) if len(w) > 2 and w not in _STOPWORDS]


def split_into_chunks(text: str, size: int = CHUNK_SIZE) -> List[str]:
    """Split on paragraph boundaries, packing paragraphs up to ~size chars."""
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", text) if p.strip()]

    chunks: List[str] = []
    current = ""

    for para in paragraphs:
        # A single huge paragraph (common in PDFs with no blank lines): hard-split it.
        while len(para) > size:
            cut = para.rfind(" ", 0, size)
            cut = cut if cut > size // 2 else size
            if current:
                chunks.append(current)
                current = ""
            chunks.append(para[:cut].strip())
            para = para[cut:].strip()

        if current and len(current) + len(para) + 2 > size:
            chunks.append(current)
            current = para
        else:
            current = f"{current}\n\n{para}" if current else para

    if current:
        chunks.append(current)

    return chunks


@dataclass
class PdfIndex:
    """Chunks of one PDF plus the numbers BM25 needs. Built once, reused per question."""
    text: str
    chunks: List[str] = field(default_factory=list)
    term_freqs: List[Counter] = field(default_factory=list)
    doc_freq: Counter = field(default_factory=Counter)
    avg_len: float = 0.0

    @classmethod
    def build(cls, text: str) -> "PdfIndex":
        index = cls(text=text)
        index.chunks = split_into_chunks(text)

        total_len = 0
        for chunk in index.chunks:
            tokens = tokenize(chunk)
            total_len += len(tokens)
            tf = Counter(tokens)
            index.term_freqs.append(tf)
            index.doc_freq.update(tf.keys())

        index.avg_len = (total_len / len(index.chunks)) if index.chunks else 0.0
        return index

    def score(self, query_tokens: List[str], i: int, k1: float = 1.5, b: float = 0.75) -> float:
        tf = self.term_freqs[i]
        doc_len = sum(tf.values()) or 1
        n = len(self.chunks)
        total = 0.0

        for term in set(query_tokens):
            f = tf.get(term, 0)
            if not f:
                continue
            df = self.doc_freq.get(term, 0)
            idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
            total += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * doc_len / (self.avg_len or 1)))

        return total


def select_context(index: PdfIndex, question: str, previous_question: str = "") -> str:
    """Return the text to give the AI for this question."""

    if len(index.text) <= FULL_TEXT_LIMIT or not index.chunks:
        return index.text

    # A follow-up like "explain that more" has no keywords of its own, so the
    # previous question helps find the right place.
    query_tokens = tokenize(question) + tokenize(previous_question)

    scores = [index.score(query_tokens, i) for i in range(len(index.chunks))]
    ranked = sorted(range(len(scores)), key=lambda i: scores[i], reverse=True)
    ranked = [i for i in ranked if scores[i] > 0]

    chosen: List[int] = []
    used = 0

    if ranked:
        for i in ranked:
            if len(chosen) >= MAX_CHUNKS:
                break
            if used + len(index.chunks[i]) > CONTEXT_BUDGET and chosen:
                continue
            chosen.append(i)
            used += len(index.chunks[i])

        # The opening chunk usually names the subject of the whole document.
        if 0 not in chosen and used + len(index.chunks[0]) <= CONTEXT_BUDGET:
            chosen.append(0)
    else:
        # Broad question ("summarize this", "what is this about") with no keyword
        # hits: sample evenly across the document instead.
        want = max(1, min(MAX_CHUNKS, CONTEXT_BUDGET // CHUNK_SIZE))
        step = max(1, len(index.chunks) // want)
        chosen = list(range(0, len(index.chunks), step))[:want]

    chosen.sort()  # keep original reading order
    return "\n\n...\n\n".join(index.chunks[i] for i in chosen)
