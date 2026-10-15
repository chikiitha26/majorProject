import re
from datetime import datetime

from fastapi import APIRouter, Depends, UploadFile, File, HTTPException

from app.auth import CurrentUser, get_current_user
from app.database.supabase import supabase
from app.services.pdf.ownership import get_pdf_for_user
from app.services.pdf.pdf_service import extract_text_from_pdf
from app.services.pdf.chunk_service import chunk_text
from app.services.activity import log_activity


router = APIRouter(
    prefix="/pdf",
    tags=["PDF"]
)


def _safe_filename(name: str) -> str:
    # Storage keys dislike spaces / unicode / slashes.
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", name or "file.pdf")
    return cleaned[-120:] or "file.pdf"


# Get ONLY the logged-in user's PDFs (with their labels attached)
@router.get("/")
def get_pdfs(user: CurrentUser = Depends(get_current_user)):
    try:
        response = (
            supabase
            .table("pdfs")
            .select("*, pdf_labels(label_id, labels(id, name))")
            .eq("user_id", user.id)
            .execute()
        )

        return response.data
    except Exception as e:
        print("GET PDFS ERROR:", e)
        raise HTTPException(status_code=500, detail=str(e))


# Upload PDF (stored under the user's own folder, owned by the user)
@router.post("/upload")
async def upload_pdf(
    file: UploadFile = File(...),
    user: CurrentUser = Depends(get_current_user),
):
    storage_path = None

    try:
        file_data = await file.read()
        file_size = len(file_data)

        # <user_id>/<timestamp>_<name>: a per-user folder, and the timestamp
        # means re-uploading a same-named file never collides (409).
        unique_suffix = datetime.utcnow().strftime("%Y%m%d%H%M%S%f")
        storage_path = f"{user.id}/{unique_suffix}_{_safe_filename(file.filename)}"

        print("Uploading to Storage...")

        supabase.storage.from_("pdfs").upload(
            path=storage_path,
            file=file_data,
            file_options={
                "content-type": "application/pdf"
            }
        )

        print("Saving PDF details...")

        insert_response = supabase.table("pdfs").insert({
            "user_id": user.id,
            "filename": file.filename,
            "storage_path": storage_path,
            "size": file_size
        }).execute()

        inserted_row = insert_response.data[0] if insert_response.data else {}

        if not inserted_row.get("id"):
            raise HTTPException(status_code=500, detail="Upload succeeded but no database record was created")

        log_activity(user, "upload", f"Uploaded - {file.filename}", inserted_row.get("id"))

        return {
            "message": "Upload successful",
            "id": inserted_row.get("id"),
            "filename": file.filename,
            "size": file_size
        }

    except HTTPException:
        _cleanup_orphan(storage_path)
        raise
    except Exception as e:
        print("UPLOAD ERROR:", e)
        _cleanup_orphan(storage_path)
        raise HTTPException(status_code=500, detail=str(e))


def _cleanup_orphan(storage_path):
    """If the DB insert failed after the file was stored, don't leave it behind."""
    if not storage_path:
        return
    try:
        supabase.storage.from_("pdfs").remove([storage_path])
    except Exception:
        pass


# ---------------- Labels ----------------

# Get the user's own labels (for the filter bar / "Add label" dropdown)
@router.get("/labels")
def get_labels(user: CurrentUser = Depends(get_current_user)):
    try:
        response = (
            supabase
            .table("labels")
            .select("*")
            .eq("user_id", user.id)
            .order("name")
            .execute()
        )

        return response.data
    except Exception as e:
        print("GET LABELS ERROR:", e)
        raise HTTPException(status_code=500, detail=str(e))


# Create a new label (owned by the user; names only need to be unique per user)
@router.post("/labels")
def create_label(payload: dict, user: CurrentUser = Depends(get_current_user)):
    name = (payload.get("name") or "").strip()

    if not name:
        raise HTTPException(status_code=400, detail="Label name is required")

    try:
        response = (
            supabase
            .table("labels")
            .insert({"name": name, "user_id": user.id})
            .execute()
        )
        return response.data[0] if response.data else {"name": name}
    except Exception as e:
        # Most likely the unique (user_id, name) constraint
        print("CREATE LABEL ERROR:", e)
        raise HTTPException(status_code=400, detail="Label already exists or could not be created")


# Delete one of the user's labels everywhere (also removes it from their PDFs)
@router.delete("/labels/{label_id}")
def delete_label(label_id: int, user: CurrentUser = Depends(get_current_user)):
    response = (
        supabase
        .table("labels")
        .delete()
        .eq("id", label_id)
        .eq("user_id", user.id)
        .execute()
    )

    if not response.data:
        raise HTTPException(status_code=404, detail="Label not found")

    return {"message": "Label deleted", "id": label_id}


# Attach a label to a PDF (both must belong to the same user)
@router.post("/{pdf_id}/labels")
def add_label_to_pdf(
    pdf_id: int,
    payload: dict,
    user: CurrentUser = Depends(get_current_user),
):
    label_id = payload.get("label_id")

    if label_id is None:
        raise HTTPException(status_code=400, detail="label_id is required")

    pdf = get_pdf_for_user(pdf_id, user)

    label = (
        supabase
        .table("labels")
        .select("id")
        .eq("id", label_id)
        .eq("user_id", pdf["user_id"])
        .limit(1)
        .execute()
    )

    if not label.data:
        raise HTTPException(status_code=404, detail="Label not found")

    try:
        response = (
            supabase
            .table("pdf_labels")
            .insert({
                "pdf_id": pdf_id,
                "label_id": label_id,
                "user_id": pdf["user_id"],
            })
            .execute()
        )
        return response.data[0] if response.data else {"pdf_id": pdf_id, "label_id": label_id}
    except Exception as e:
        # Most likely already attached (unique constraint) — treat as a no-op success
        print("ATTACH LABEL ERROR:", e)
        return {"pdf_id": pdf_id, "label_id": label_id, "already_attached": True}


# Remove a label from a single PDF (doesn't delete the label itself)
@router.delete("/{pdf_id}/labels/{label_id}")
def remove_label_from_pdf(
    pdf_id: int,
    label_id: int,
    user: CurrentUser = Depends(get_current_user),
):
    get_pdf_for_user(pdf_id, user)

    supabase.table("pdf_labels").delete().eq("pdf_id", pdf_id).eq("label_id", label_id).execute()
    return {"message": "Label removed from PDF", "pdf_id": pdf_id, "label_id": label_id}


# Delete PDF (removes both the storage file and the DB row)
@router.delete("/{pdf_id}")
def delete_pdf(pdf_id: int, user: CurrentUser = Depends(get_current_user)):
    try:
        pdf = get_pdf_for_user(pdf_id, user)

        storage_path = pdf["storage_path"]

        print("Removing from Storage...")
        supabase.storage.from_("pdfs").remove([storage_path])

        print("Removing PDF record...")
        supabase.table("pdfs").delete().eq("id", pdf_id).execute()

        return {"message": "PDF deleted successfully", "id": pdf_id}

    except HTTPException:
        raise
    except Exception as e:
        print("DELETE ERROR:", e)
        raise HTTPException(status_code=500, detail=str(e))


# Get a temporary download link for a PDF
@router.get("/{pdf_id}/download")
def download_pdf(pdf_id: int, user: CurrentUser = Depends(get_current_user)):
    try:
        pdf = get_pdf_for_user(pdf_id, user)

        storage_path = pdf["storage_path"]

        # Signed URL valid for 60 seconds — plenty of time for the
        # browser to start the download right after the request.
        signed = supabase.storage.from_("pdfs").create_signed_url(storage_path, 60)

        # Different supabase-py versions key this differently, so check both.
        url = signed.get("signedURL") or signed.get("signed_url") or signed.get("signedUrl")

        if not url:
            raise HTTPException(status_code=500, detail="Failed to generate download link")

        return {"url": url, "filename": pdf["filename"]}

    except HTTPException:
        raise
    except Exception as e:
        print("DOWNLOAD ERROR:", e)
        raise HTTPException(status_code=500, detail=str(e))


# Extract PDF text + chunks
@router.get("/{pdf_id}/text")
def get_pdf_text(pdf_id: int, user: CurrentUser = Depends(get_current_user)):
    try:
        pdf_data = get_pdf_for_user(pdf_id, user)

        text = extract_text_from_pdf(
            pdf_data["storage_path"]
        )

        chunks = chunk_text(text)

        return {
            "filename": pdf_data["filename"],
            "text": text,
            "chunks": chunks
        }

    except HTTPException:
        raise
    except Exception as e:
        print("GET PDF TEXT ERROR:", e)
        raise HTTPException(status_code=500, detail=str(e))
