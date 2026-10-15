"""
Remember each PDF's extracted text + search index in memory.

Without this, EVERY tutor question re-downloaded the PDF from storage and
re-read all its pages. storage_path is unique per upload (it contains a
timestamp), so a cached entry can never be stale.
"""

import threading
from collections import OrderedDict

from app.services.pdf.pdf_service import extract_text_from_pdf
from app.services.pdf.retrieval import PdfIndex

_MAX_PDFS = 20          # keeps memory bounded; least-recently-used is dropped
_cache: "OrderedDict[str, PdfIndex]" = OrderedDict()
_lock = threading.Lock()


def get_pdf_index(storage_path: str) -> PdfIndex:
    with _lock:
        index = _cache.get(storage_path)
        if index is not None:
            _cache.move_to_end(storage_path)
            return index

    # Slow part (download + read pages) happens outside the lock.
    text = extract_text_from_pdf(storage_path)
    index = PdfIndex.build(text)

    with _lock:
        _cache[storage_path] = index
        _cache.move_to_end(storage_path)
        while len(_cache) > _MAX_PDFS:
            _cache.popitem(last=False)

    return index


def forget_pdf(storage_path: str) -> None:
    with _lock:
        _cache.pop(storage_path, None)
