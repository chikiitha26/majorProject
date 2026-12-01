
import fitz
from app.database.supabase import supabase


def extract_text_from_pdf(storage_path):

    print("Downloading PDF...")

    pdf_bytes = (
        supabase
        .storage
        .from_("pdfs")
        .download(storage_path)
    )

    pages = []

    with fitz.open(stream=pdf_bytes, filetype="pdf") as document:

        for page_number, page in enumerate(document, start=1):

            page_text = page.get_text("text").strip()

            if page_text:
                pages.append(
                    f"[PDF PAGE {page_number}]\n{page_text}"
                )

    return "\n\n".join(pages)
