from datetime import datetime
from pydantic import BaseModel, Field


class GradeResult(BaseModel):
    score: int = Field(..., ge=0, le=3, description="TOEIC Writing Part 1 score from 0 to 3")
    grammar_feedback: str = Field(..., description="Feedback on grammar and word forms of the two keywords (in Vietnamese)")
    relevance_feedback: str = Field(..., description="Feedback on how well the sentence describes the image and uses both keywords (in Vietnamese)")
    improved_sentences: list[str] = Field(..., description="2 to 3 natural, high-scoring TOEIC sample sentences for this image and keywords")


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