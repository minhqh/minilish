from pathlib import Path
from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.gemini import grade_toeic_email, grade_toeic_essay
from app.models import PracticeAttempt, PracticeItem
from app.schemas import (
    EmailCreateRequest,
    EssayCreateRequest,
    PracticeAttemptOut,
    PracticeItemDetailOut,
    PracticeItemOut,
    PracticeSubmitTextRequest,
)

router = APIRouter(prefix="/api/writing", tags=["writing-long"])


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
def list_writing_items(
    part: str = Query(..., pattern="^(w_email|w_essay)$"),
    db: Session = Depends(get_db),
):
    items = (
        db.query(PracticeItem)
        .filter(PracticeItem.skill == "writing", PracticeItem.part == part)
        .order_by(PracticeItem.created_at.desc())
        .all()
    )
    return [_to_item_out(i) for i in items]


@router.get("/items/{item_id}", response_model=PracticeItemDetailOut)
def get_writing_item_detail(item_id: int, db: Session = Depends(get_db)):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài.")

    attempts = (
        db.query(PracticeAttempt)
        .filter(PracticeAttempt.item_id == item_id)
        .order_by(PracticeAttempt.created_at.desc())
        .all()
    )
    base = _to_item_out(item)
    return PracticeItemDetailOut(**base.model_dump(), attempts=attempts)


@router.post("/email", response_model=PracticeItemOut)
def create_email_item(payload: EmailCreateRequest, db: Session = Depends(get_db)):
    cleaned_directions = [d.strip() for d in payload.directions if d.strip()]
    if not cleaned_directions:
        raise HTTPException(status_code=400, detail="Cần ít nhất 1 yêu cầu (direction).")

    item = PracticeItem(
        skill="writing",
        part="w_email",
        title=payload.title.strip(),
        content_json={
            "sender": payload.sender.strip(),
            "subject": payload.subject.strip(),
            "email_body": payload.email_body.strip(),
            "directions": cleaned_directions,
        },
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_item_out(item)


@router.post("/essay", response_model=PracticeItemOut)
def create_essay_item(payload: EssayCreateRequest, db: Session = Depends(get_db)):
    item = PracticeItem(
        skill="writing",
        part="w_essay",
        title=payload.title.strip(),
        content_json={
            "category": payload.category.strip() or "General",
            "topic_prompt": payload.topic_prompt.strip(),
        },
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return _to_item_out(item)


@router.delete("/items/{item_id}")
def delete_writing_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài.")
    db.delete(item)
    db.commit()
    return {"deleted": True, "id": item_id}


@router.post("/items/{item_id}/submit", response_model=PracticeAttemptOut)
def submit_writing_item(
    item_id: int,
    payload: PracticeSubmitTextRequest,
    x_gemini_api_key: str = Header(..., alias="X-Gemini-Api-Key"),
    db: Session = Depends(get_db),
):
    item = db.query(PracticeItem).filter(PracticeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Không tìm thấy đề bài.")
    if not x_gemini_api_key.strip():
        raise HTTPException(status_code=400, detail="Thiếu Gemini API Key.")

    user_text = payload.user_text.strip()
    try:
        if item.part == "w_email":
            grade = grade_toeic_email(x_gemini_api_key.strip(), item.content_json, user_text)
            max_score = 4
        elif item.part == "w_essay":
            grade = grade_toeic_essay(x_gemini_api_key.strip(), item.content_json, user_text)
            max_score = 5
        else:
            raise HTTPException(status_code=400, detail=f"Part không hỗ trợ: {item.part}")
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Lỗi gọi Gemini API: {exc}") from exc

    attempt = PracticeAttempt(
        item_id=item.id,
        user_text=user_text,
        score=grade.score,
        max_score=max_score,
        feedback_json=grade.model_dump(),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return attempt