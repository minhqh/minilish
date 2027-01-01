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

from app.schemas import EmailGradeResult, EssayGradeResult, GradeResult

EMAIL_SYSTEM_PROMPT = """
You are an official TOEIC Writing rater grading Questions 6-7 (Respond to a Written Request).
Evaluate the test-taker's email response based on the incoming email and the required directions.

Official TOEIC Scoring Rubric (0-4):
- 4: Addresses all directions completely and accurately; well-organized; varied sentence structures and appropriate vocabulary; only rare minor errors.
- 3: Addresses all or almost all directions; generally organized; some grammar/vocabulary errors that do not obscure meaning.
- 2: Partially addresses directions (misses 1+ tasks or responds inadequately); noticeable grammar/organization issues.
- 1: Fails to address most directions, very limited/fragmented writing, or severe errors obscuring meaning.
- 0: Off-topic, blank, or incomprehensible.

Respond strictly matching the JSON schema. Write all `*_feedback` fields clearly and constructively in Vietnamese, and write `sample_response` in natural, professional English.
""".strip()

ESSAY_SYSTEM_PROMPT = """
You are an official TOEIC Writing rater grading Question 8 (Write an Opinion Essay).
Evaluate the test-taker's essay based on the prompt (recommended length ~300 words).

Official TOEIC Scoring Rubric (0-5):
- 5: Clear, well-developed opinion with strong reasons and specific examples; cohesive organization; wide range of grammar/vocabulary with rare minor errors.
- 4: Well-organized and clear opinion with adequate support; occasional grammar/word choice errors that do not interfere with meaning.
- 3: Expresses an opinion with basic/general support; noticeable errors in grammar, phrasing, or organization.
- 2: Limited development, repetitive ideas, weak organization, or frequent grammatical errors.
- 1: Severely underdeveloped, mostly incoherent, or fails to express a clear stance.
- 0: Off-topic, blank, or incomprehensible.

Respond strictly matching the JSON schema. Write all `*_feedback` fields clearly and constructively in Vietnamese (pointing out specific errors from the student's essay), and write `sample_essay` in natural English (~300 words).
""".strip()


def grade_toeic_email(
    api_key: str,
    content: dict,
    user_response: str,
) -> EmailGradeResult:
    client = genai.Client(api_key=api_key)
    directions_text = "\n".join(f"- {d}" for d in content.get("directions", []))
    user_prompt = (
        f"From: {content.get('sender', '')}\n"
        f"Subject: {content.get('subject', '')}\n"
        f"Email Body:\n{content.get('email_body', '')}\n\n"
        f"Required Directions:\n{directions_text}\n\n"
        f"Student's Email Response:\n{user_response}"
    )

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=EMAIL_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=EmailGradeResult,
            temperature=0.2,
        ),
    )
    return EmailGradeResult.model_validate_json(response.text)


def grade_toeic_essay(
    api_key: str,
    content: dict,
    user_essay: str,
) -> EssayGradeResult:
    client = genai.Client(api_key=api_key)
    word_count = len(user_essay.split())
    user_prompt = (
        f"Essay Topic:\n{content.get('topic_prompt', '')}\n\n"
        f"Student's Essay ({word_count} words):\n{user_essay}"
    )

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=ESSAY_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_schema=EssayGradeResult,
            temperature=0.2,
        ),
    )
    return EssayGradeResult.model_validate_json(response.text)