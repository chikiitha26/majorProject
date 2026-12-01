
"""
Pick the parts of a PDF that are relevant to a question.

The PDF is divided into chunks, scored using BM25, and
the most relevant chunks are selected for the AI.

Each chunk also preserves its original PDF page number.
"""

import math
import re
from collections import Counter
from dataclasses import dataclass, field
from typing import List


# Configuration
FULL_TEXT_LIMIT = 15_000
CONTEXT_BUDGET = 10_000
CHUNK_SIZE = 1_200
MAX_CHUNKS = 8

_STOPWORDS = frozenset("""
a an and are as at be but by can do does for from had has have how i if in into is it
its me my of on or our so than that the their them then there these they this to was
we were what when where which who whom why will with you your about explain tell give
please define describe mean means
""".split())

_WORD_RE = re.compile(r"[a-z0-9]+")

# Detect page markers generated during PDF extraction
PAGE_MARKER_RE = re.compile(r"(?m)^\[PDF PAGE (\d+)\]\s*$")


def tokenize(text: str) -> List[str]:
    return [
        w for w in _WORD_RE.findall(text.lower())
        if len(w) > 2 and w not in _STOPWORDS
    ]


def split_into_chunks(text: str, size: int = CHUNK_SIZE) -> List[str]:
    """Split text on paragraph boundaries."""

    paragraphs = [
        p.strip()
        for p in re.split(r"\n\s*\n", text)
        if p.strip()
    ]

    chunks: List[str] = []
    current = ""

    for para in paragraphs:

        # Split very large paragraphs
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


def split_into_chunks_with_pages(text: str, size: int = CHUNK_SIZE):
    """
    Split PDF text into chunks while preserving page numbers.

    Returns:
        chunks: List of text chunks
        chunk_pages: Original PDF page number for each chunk
    """

    matches = list(PAGE_MARKER_RE.finditer(text))

    # Support older cached text without page markers
    if not matches:
        chunks = split_into_chunks(text, size)
        return chunks, [[] for _ in chunks]

    chunks = []
    chunk_pages = []

    for i, match in enumerate(matches):

        page_number = int(match.group(1))

        start = match.end()
        end = (
            matches[i + 1].start()
            if i + 1 < len(matches)
            else len(text)
        )

        page_text = text[start:end].strip()

        if not page_text:
            continue

        page_chunks = split_into_chunks(page_text, size)

        for chunk in page_chunks:
            chunks.append(chunk)
            chunk_pages.append([page_number])

    return chunks, chunk_pages


@dataclass
class PdfIndex:
    """Chunks of one PDF plus BM25 data and page metadata."""

    text: str

    chunks: List[str] = field(default_factory=list)
    chunk_pages: List[List[int]] = field(default_factory=list)

    term_freqs: List[Counter] = field(default_factory=list)
    doc_freq: Counter = field(default_factory=Counter)

    avg_len: float = 0.0

    @classmethod
    def build(cls, text: str) -> "PdfIndex":

        index = cls(text=text)

        # Create chunks with page information
        index.chunks, index.chunk_pages = (
            split_into_chunks_with_pages(text)
        )

        total_len = 0

        for chunk in index.chunks:

            tokens = tokenize(chunk)

            total_len += len(tokens)

            tf = Counter(tokens)

            index.term_freqs.append(tf)

            index.doc_freq.update(tf.keys())

        index.avg_len = (
            total_len / len(index.chunks)
            if index.chunks else 0.0
        )

        return index

    def score(
        self,
        query_tokens: List[str],
        i: int,
        k1: float = 1.5,
        b: float = 0.75
    ) -> float:

        tf = self.term_freqs[i]

        doc_len = sum(tf.values()) or 1

        n = len(self.chunks)

        total = 0.0

        for term in set(query_tokens):

            f = tf.get(term, 0)

            if not f:
                continue

            df = self.doc_freq.get(term, 0)

            idf = math.log(
                1 + (n - df + 0.5) / (df + 0.5)
            )

            total += idf * (
                (f * (k1 + 1)) /
                (
                    f + k1 * (
                        1 - b + b * doc_len /
                        (self.avg_len or 1)
                    )
                )
            )

        return total


def select_context(
    index: PdfIndex,
    question: str,
    previous_question: str = ""
) -> str:

    """Return relevant PDF chunks with their source page numbers."""

    # Small PDFs are sent completely
    if len(index.text) <= FULL_TEXT_LIMIT or not index.chunks:
        return index.text

    # Include previous question for follow-up queries
    query_tokens = (
        tokenize(question) +
        tokenize(previous_question)
    )

    scores = [
        index.score(query_tokens, i)
        for i in range(len(index.chunks))
    ]

    ranked = sorted(
        range(len(scores)),
        key=lambda i: scores[i],
        reverse=True
    )

    ranked = [
        i for i in ranked
        if scores[i] > 0
    ]

    chosen: List[int] = []

    used = 0

    if ranked:

        for i in ranked:

            if len(chosen) >= MAX_CHUNKS:
                break

            if (
                used + len(index.chunks[i]) > CONTEXT_BUDGET
                and chosen
            ):
                continue

            chosen.append(i)

            used += len(index.chunks[i])

        # Include opening chunk when possible
        if (
            0 not in chosen
            and used + len(index.chunks[0]) <= CONTEXT_BUDGET
        ):
            chosen.append(0)

    else:

        # Sample chunks for broad questions
        want = max(
            1,
            min(MAX_CHUNKS, CONTEXT_BUDGET // CHUNK_SIZE)
        )

        step = max(
            1,
            len(index.chunks) // want
        )

        chosen = list(
            range(0, len(index.chunks), step)
        )[:want]

    # Preserve original reading order
    chosen.sort()

    # Add page references to retrieved chunks
    result = []

    for i in chosen:

        pages = index.chunk_pages[i]

        if pages:
            source = ", ".join(
                str(page) for page in pages
            )

            page_header = f"[Source: PDF Page {source}]"

        else:
            page_header = "[Source: Page information unavailable]"

        result.append(
            f"{page_header}\n{index.chunks[i]}"
        )

    return "\n\n...\n\n".join(result)
