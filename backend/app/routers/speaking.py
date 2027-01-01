import json
import os
import shutil
import uuid
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.gemini import SPEAKING_PART_CONFIG, grade_toeic_speaking
from app.models import PracticeAttempt, PracticeItem
from app.schemas import PracticeAttemptOut, PracticeItemDetailOut, PracticeItemOut

router = APIRouter(prefix="/api/speaking", tags=["speaking"])

UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", "uploads"))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def _to_item_out(item: PracticeItem) -> PracticeItemOut:
    media_url = f"/uploads/{Path(item.media_path).name}" if item.media_path else None
    return PracticeItemOut(
        id=item.id,
        skill=item.skill,
        part=item.part,
        title=item.title,
        content_json=item.content_json,
        media_url=media_url,
        created_at=item.created_at,
    )


@router.get("/items", response_model=list[PracticeItemOut])
def list_speaking_items(
    part: str = Query(..., description="Speaking part key"),
    db: Session = Depends(get_db),
):
    if part not in SPEAKING_PART_CONFIG:
        raise HTTPException(status_code=400, detail="Part Speaking không hợp lệ.")
    items = (
        db.query(PracticeItem)
        .filter(PracticeItem.skill == "speaking", PracticeItem.part == part)
        .order_by(PracticeItem.created_at.desc())
        .all()
    )
    return [_to_item_out(i) for i in items]


@router.get("/items/{item_id}", response_model=PracticeItemDetailOut)
def get_speaking_item_detail(item_id: int, db: Session = Depends(get_db)):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề Speaking.")

    attempts = (
        db.query(PracticeAttempt)
        .filter(PracticeAttempt.item_id == item_id)
        .order_by(PracticeAttempt.created_at.desc())
        .all()
    )
    base = _to_item_out(item)
    return PracticeItemDetailOut(**base.model_dump(), attempts=attempts)


@router.post("/items", response_model=PracticeItemOut)
def create_speaking_item(
    part: str = Form(...),
    title: str = Form(...),
    content_json: str = Form(...),
    image: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
):
    if part not in SPEAKING_PART_CONFIG:
        raise HTTPException(status_code=400, detail="Part Speaking không hợp lệ.")

    try:
        parsed_content = json.loads(content_json)
        if not isinstance(parsed_content, dict):
            raise ValueError()
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="content_json phải là JSON object hợp lệ.") from exc

    media_path: str | None = None
    if image is not None and image.filename:
        if not image.content_type or not image.content_type.startswith("image/"):
            raise HTTPException(status_code=400, detail="File đính kèm phải là định dạng ảnh.")
        ext = Path(image.filename).suffix or ".jpg"
        filename = f"spk_img_{uuid.uuid4().hex}{ext}"
        file_path = UPLOAD_DIR / filename
        with file_path.open("wb") as buffer:
            shutil.copyfileobj(image.file, buffer)
        media_path = str(file_path)

    if part == "s_describe_picture" and not media_path:
        raise HTTPException(status_code=400, detail="Dạng Q3–4 (Describe a Picture) bắt buộc có ảnh.")

    item = PracticeItem(
        skill="speaking",
        part=part,
        title=title.strip(),
        content_json=parsed_content,
        media_path=media_path,
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_item_out(item)


@router.delete("/items/{item_id}")
def delete_speaking_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề Speaking.")
    db.delete(item)
    db.commit()
    return {"deleted": True, "id": item_id}


@router.post("/items/{item_id}/submit", response_model=PracticeAttemptOut)
async def submit_speaking_audio(
    item_id: int,
    audio: UploadFile = File(...),
    x_gemini_api_key: str = Header(..., alias="X-Gemini-Api-Key"),
    db: Session = Depends(get_db),
):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề Speaking.")
    if not x_gemini_api_key.strip():
        raise HTTPException(status_code=400, detail="Thiếu Gemini API Key.")

    audio_bytes = await audio.read()
    if len(audio_bytes) < 500:
        raise HTTPException(status_code=400, detail="File ghi âm quá ngắn hoặc rỗng.")

    mime_type = (audio.content_type or "audio/webm").split(";")[0].strip()
    ext_map = {"audio/webm": ".webm", "audio/ogg": ".ogg", "audio/mp4": ".m4a", "audio/wav": ".wav"}
    ext = ext_map.get(mime_type, ".webm")
    filename = f"spk_audio_{uuid.uuid4().hex}{ext}"
    file_path = UPLOAD_DIR / filename
    file_path.write_bytes(audio_bytes)

    try:
        grade, max_score = grade_toeic_speaking(
            api_key=x_gemini_api_key.strip(),
            part=item.part,
            content=item.content_json,
            audio_bytes=audio_bytes,
            audio_mime_type=mime_type,
            image_file_path=item.media_path,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Lỗi gọi Gemini API: {exc}") from exc

    attempt = PracticeAttempt(
        item_id=item.id,
        user_text=grade.transcript,
        audio_path=f"/uploads/{filename}",
        score=grade.score,
        max_score=max_score,
        feedback_json=grade.model_dump(),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt