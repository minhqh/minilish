from datetime import datetime
from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from app.database import Base


class Prompt(Base):
    __tablename__ = "prompts"

    id = Column(Integer, primary_key=True, index=True)
    image_path = Column(String(255), nullable=False)
    keyword_1 = Column(String(50), nullable=False)
    keyword_2 = Column(String(50), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    submissions = relationship(
        "Submission", back_populates="prompt", cascade="all, delete-orphan"
    )


class Submission(Base):
    __tablename__ = "submissions"

    id = Column(Integer, primary_key=True, index=True)
    prompt_id = Column(Integer, ForeignKey("prompts.id", ondelete="CASCADE"), nullable=False)
    user_sentence = Column(Text, nullable=False)
    score = Column(Integer, nullable=False)
    grammar_feedback = Column(Text, nullable=False)
    relevance_feedback = Column(Text, nullable=False)
    improved_sentences = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    prompt = relationship("Prompt", back_populates="submissions")


class PracticeItem(Base):
    __tablename__ = "practice_items"

    id = Column(Integer, primary_key=True, index=True)
    skill = Column(String(32), index=True, nullable=False)  
    part = Column(String(32), index=True, nullable=False)   
    title = Column(String(200), nullable=False)
    content_json = Column(JSON, nullable=False)
    media_path = Column(String(255), nullable=True)         
    created_at = Column(DateTime, default=datetime.utcnow)

    attempts = relationship(
        "PracticeAttempt", back_populates="item", cascade="all, delete-orphan"
    )


class PracticeAttempt(Base):
    __tablename__ = "practice_attempts"

    id = Column(Integer, primary_key=True, index=True)
    item_id = Column(Integer, ForeignKey("practice_items.id", ondelete="CASCADE"), nullable=False)
    user_text = Column(Text, nullable=True)
    audio_path = Column(String(255), nullable=True)        
    score = Column(Integer, nullable=False)
    max_score = Column(Integer, nullable=False)
    feedback_json = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    item = relationship("PracticeItem", back_populates="attempts")