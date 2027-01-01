from datetime import datetime
from pydantic import BaseModel, Field


class GradeResult(BaseModel):
    score: int = Field(
        ..., ge=0, le=3, description="TOEIC Writing Part 1 score from 0 to 3"
    )
    grammar_feedback: str = Field(
        ...,
        description="Feedback on grammar and word forms of the two keywords (in Vietnamese)",
    )
    relevance_feedback: str = Field(
        ...,
        description="Feedback on how well the sentence describes the image and uses both keywords (in Vietnamese)",
    )
    improved_sentences: list[str] = Field(
        ...,
        description="2 to 3 natural, high-scoring TOEIC sample sentences for this image and keywords",
    )


class SubmitRequest(BaseModel):
    user_sentence: str = Field(..., min_length=1, max_length=500)


class SubmissionOut(BaseModel):
    id: int
    prompt_id: int
    user_sentence: str
    score: int
    grammar_feedback: str
    relevance_feedback: str
    improved_sentences: list[str]
    created_at: datetime

    model_config = {"from_attributes": True}


class PromptOut(BaseModel):
    id: int
    image_url: str
    keyword_1: str
    keyword_2: str
    created_at: datetime

    model_config = {"from_attributes": True}


class PromptDetailOut(PromptOut):
    submissions: list[SubmissionOut] = []


from typing import Any


class EmailCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    sender: str = Field(..., min_length=1, max_length=150)
    subject: str = Field(..., min_length=1, max_length=200)
    email_body: str = Field(..., min_length=1, max_length=4000)
    directions: list[str] = Field(..., min_length=1)


class EssayCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    category: str = Field(default="General", max_length=80)
    topic_prompt: str = Field(..., min_length=1, max_length=2000)


class EmailGradeResult(BaseModel):
    score: int = Field(
        ..., ge=0, le=4, description="TOEIC Writing Q6-7 score from 0 to 4"
    )
    task_completion_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese checking whether all directions were addressed",
    )
    grammar_vocab_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese on grammar, tone, and vocabulary variety",
    )
    organization_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese on email structure, opening/closing, and flow",
    )
    sample_response: str = Field(
        ...,
        description="A complete, natural 4/4 TOEIC sample email response in English",
    )


class EssayGradeResult(BaseModel):
    score: int = Field(
        ..., ge=0, le=5, description="TOEIC Writing Q8 score from 0 to 5"
    )
    ideas_and_support_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese on thesis clarity, arguments, and supporting examples",
    )
    organization_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese on essay structure, paragraphing, and transitions",
    )
    grammar_vocab_feedback: str = Field(
        ...,
        description="Feedback in Vietnamese on grammar accuracy, sentence variety, and vocabulary",
    )
    sample_essay: str = Field(
        ...,
        description="A well-structured 5/5 TOEIC opinion essay sample (~300 words) in English",
    )


class PracticeSubmitTextRequest(BaseModel):
    user_text: str = Field(..., min_length=1, max_length=10000)


class PracticeAttemptOut(BaseModel):
    id: int
    item_id: int
    user_text: str | None = None
    audio_path: str | None = None
    score: int
    max_score: int
    feedback_json: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class PracticeItemOut(BaseModel):
    id: int
    skill: str
    part: str
    title: str
    content_json: dict[str, Any]
    media_url: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class PracticeItemDetailOut(PracticeItemOut):
    attempts: list[PracticeAttemptOut] = []

class SpeakingGradeResult(BaseModel):
    score: int = Field(..., ge=0, le=5, description="TOEIC Speaking score (0-3 for Q1-10, 0-5 for Q11)")
    transcript: str = Field(
        ..., description="Accurate verbatim transcription of what the student actually spoke"
    )
    pronunciation_intonation_feedback: str = Field(
        ..., description="Feedback in Vietnamese on pronunciation, word stress, intonation, and pacing"
    )
    grammar_vocab_feedback: str = Field(
        ..., description="Feedback in Vietnamese on grammar accuracy, sentence structures, and vocabulary"
    )
    content_delivery_feedback: str = Field(
        ..., description="Feedback in Vietnamese on task completion, relevance, coherence, and fluency"
    )
    sample_answer: str = Field(
        ..., description="A natural, high-scoring spoken sample in English (for Read Aloud, provide phrasing/stress tips with '/' pauses)"
    )