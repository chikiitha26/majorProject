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

    document = fitz.open(
        stream=pdf_bytes,
        filetype="pdf"
    )

    text = ""

    for page in document:
        text += page.get_text()

    document.close()

    return text