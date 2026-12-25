import mimetypes
from pathlib import Path
from google import genai
from google.genai import types
from app.schemas import GradeResult

SYSTEM_PROMPT = """
You are an official TOEIC Writing rater grading Questions 1-5 (Write a sentence based on a picture).
Evaluate the test-taker's single sentence against the provided picture and the two mandatory keywords.

Official TOEIC Scoring Rubric (0-3):
- 3: One complete, grammatically correct sentence that accurately describes the picture and uses both keywords properly (inflected forms like plural/tense are allowed unless restricted, keep word class accurate).
- 2: One sentence that describes the picture and uses both keywords, but has minor grammatical errors that do not interfere with meaning.
- 1: Major grammatical errors, missing one keyword, fragments/multiple sentences, or weak connection to the picture.
- 0: Off-topic, blank, or incomprehensible.

Respond strictly matching the JSON schema. Write `grammar_feedback` and `relevance_feedback` clearly in Vietnamese so the learner can understand mistakes quickly, and provide `improved_sentences` in natural English.
""".strip()


def grade_toeic_sentence(
    api_key: str,
    image_file_path: str,
    keyword_1: str,
    keyword_2: str,
    user_sentence: str,
) -> GradeResult:
    client = genai.Client(api_key=api_key)

    path = Path(image_file_path)
    mime_type, _ = mimetypes.guess_type(path)
    mime_type = mime_type or "image/jpeg"
    image_bytes = path.read_bytes()

    user_prompt = (
        f"Mandatory Keywords: '{keyword_1}' and '{keyword_2}'\n"
        f'Student\'s Sentence: "{user_sentence}"'
    )

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=[
            types.Part.from_bytes(data=image_bytes, mime_type=mime_type),
            user_prompt,
        ],
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=GradeResult,
            temperature=0.2,
        ),
    )

    return GradeResult.model_validate_json(response.text)
