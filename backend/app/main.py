import sys
import os
import shutil
import uuid
from pathlib import Path
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session

from app.database import Base, engine, get_db
from app.gemini import grade_toeic_sentence
from app.models import (
    Prompt,
    Submission,
    PracticeAttempt,
    PracticeItem,
    Prompt,
    Submission,
)  # noqa: F401
from app.routers.speaking import router as speaking_router
from app.routers.writing_long import router as writing_long_router
from app.schemas import PromptDetailOut, PromptOut, SubmissionOut, SubmitRequest
from fastapi.responses import FileResponse

Base.metadata.create_all(bind=engine)

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(title="minilish API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
app.include_router(writing_long_router)
app.include_router(speaking_router)


def _to_prompt_out(prompt: Prompt) -> PromptOut:
    filename = Path(prompt.image_path).name
    return PromptOut(
        id=prompt.id,
        image_url=f"/uploads/{filename}",
        keyword_1=prompt.keyword_1,
        keyword_2=prompt.keyword_2,
        created_at=prompt.created_at,
    )


@app.post("/api/prompts", response_model=PromptOut)
def create_prompt(
    keyword_1: str = Form(...),
    keyword_2: str = Form(...),
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400, detail="File tải lên phải là định dạng ảnh."
        )

    ext = Path(image.filename or "image.jpg").suffix or ".jpg"
    filename = f"{uuid.uuid4().hex}{ext}"
    file_path = UPLOAD_DIR / filename

    with file_path.open("wb") as buffer:
        shutil.copyfileobj(image.file, buffer)

    prompt = Prompt(
        image_path=str(file_path),
        keyword_1=keyword_1.strip(),
        keyword_2=keyword_2.strip(),
    )
    db.add(prompt)
    db.commit()
    db.refresh(prompt)
    return _to_prompt_out(prompt)


@app.get("/api/prompts", response_model=list[PromptOut])
def list_prompts(db: Session = Depends(get_db)):
    prompts = db.query(Prompt).order_by(Prompt.created_at.desc()).all()
    return [_to_prompt_out(p) for p in prompts]


@app.get("/api/prompts/{prompt_id}", response_model=PromptDetailOut)
def get_prompt_detail(prompt_id: int, db: Session = Depends(get_db)):
    prompt = db.query(Prompt).filter(Prompt.id == prompt_id).first()
    if not prompt:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài.")

    submissions = (
        db.query(Submission)
        .filter(Submission.prompt_id == prompt_id)
        .order_by(Submission.created_at.desc())
        .all()
    )

    base = _to_prompt_out(prompt)
    return PromptDetailOut(**base.model_dump(), submissions=submissions)


@app.post("/api/prompts/{prompt_id}/submit", response_model=SubmissionOut)
def submit_sentence(
    prompt_id: int,
    payload: SubmitRequest,
    x_gemini_api_key: str = Header(..., alias="X-Gemini-Api-Key"),
    db: Session = Depends(get_db),
):
    prompt = db.query(Prompt).filter(Prompt.id == prompt_id).first()
    if not prompt:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài.")

    if not x_gemini_api_key.strip():
        raise HTTPException(status_code=400, detail="Thiếu Gemini API Key.")

    try:
        grade = grade_toeic_sentence(
            api_key=x_gemini_api_key.strip(),
            image_file_path=prompt.image_path,
            keyword_1=prompt.keyword_1,
            keyword_2=prompt.keyword_2,
            user_sentence=payload.user_sentence.strip(),
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502, detail=f"Lỗi gọi Gemini API: {exc}"
        ) from exc

    submission = Submission(
        prompt_id=prompt.id,
        user_sentence=payload.user_sentence.strip(),
        score=grade.score,
        grammar_feedback=grade.grammar_feedback,
        relevance_feedback=grade.relevance_feedback,
        improved_sentences=grade.improved_sentences,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


# Phục vụ giao diện React đã build từ frontend/dist
_MEIPASS = getattr(sys, "_MEIPASS", None)
if _MEIPASS:
    FRONTEND_DIST_DIR = Path(_MEIPASS) / "frontend" / "dist"
else:
    FRONTEND_DIST_DIR = (
        Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
    )

if FRONTEND_DIST_DIR.exists():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_DIST_DIR / "assets")),
        name="frontend-assets",
    )

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        target_file = FRONTEND_DIST_DIR / full_path
        if full_path and target_file.is_file():
            return FileResponse(target_file)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
