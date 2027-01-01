import mimetypes
from pathlib import Path
from google import genai
from google.genai import types
from app.schemas import GradeResult, SpeakingGradeResult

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

SPEAKING_PART_CONFIG = {
    "s_read_aloud": {
        "name": "Questions 1-2: Read a Text Aloud",
        "max_score": 3,
        "rubric": (
            "Scale 0-3 (Pronunciation, Intonation & Stress):\n"
            "- 3: Highly intelligible pronunciation; natural stress, rhythm, and intonation matching punctuation and meaning.\n"
            "- 2: Generally intelligible with minor mispronunciations or occasional unnatural pauses/stress.\n"
            "- 1: Frequent mispronunciations, choppy rhythm, or flat intonation that strains the listener.\n"
            "- 0: Silent, completely unintelligible, or did not read the given text."
        ),
    },
    "s_describe_picture": {
        "name": "Questions 3-4: Describe a Picture",
        "max_score": 3,
        "rubric": (
            "Scale 0-3:\n"
            "- 3: Clear, detailed, accurate description of the main action, people, and background; good grammar/vocab and clear delivery.\n"
            "- 2: Accurately describes main elements with minor grammar/vocab errors or slightly limited detail.\n"
            "- 1: Very limited description, major errors obscuring meaning, or inaccurate details.\n"
            "- 0: Silent, off-topic, or incomprehensible."
        ),
    },
    "s_respond_questions": {
        "name": "Questions 5-7: Respond to Questions",
        "max_score": 3,
        "rubric": (
            "Scale 0-3:\n"
            "- 3: Directly and thoroughly answers the question with relevant details/reasons; clear delivery and accurate grammar.\n"
            "- 2: Answers the question appropriately but with minor language errors or slightly brief support.\n"
            "- 1: Incomplete answer, frequent pauses, or significant errors interfering with meaning.\n"
            "- 0: Silent, off-topic, or incomprehensible."
        ),
    },
    "s_respond_info": {
        "name": "Questions 8-10: Respond to Questions Using Information Provided",
        "max_score": 3,
        "rubric": (
            "Scale 0-3:\n"
            "- 3: Accurately extracts and communicates all required facts from the provided schedule/document; clear and natural delivery.\n"
            "- 2: Mostly accurate information (may miss a minor detail) with minor grammar or delivery issues.\n"
            "- 1: Missing key information, factual inaccuracies, or heavy hesitation.\n"
            "- 0: Silent, completely inaccurate, or incomprehensible."
        ),
    },
    "s_opinion": {
        "name": "Question 11: Express an Opinion",
        "max_score": 5,
        "rubric": (
            "Scale 0-5:\n"
            "- 5: Clear opinion well-supported by specific reasons and examples; sustained, fluent delivery; varied and accurate grammar/vocab.\n"
            "- 4: Clear opinion with solid reasons; generally fluent with minor grammar/pronunciation slips.\n"
            "- 3: States an opinion with basic or repetitive support; noticeable hesitation or language errors.\n"
            "- 2: Limited development, frequent pauses, or errors that make ideas hard to follow.\n"
            "- 1: Very brief, fragmented, or mostly unclear.\n"
            "- 0: Silent, off-topic, or incomprehensible."
        ),
    },
}


def grade_toeic_speaking(
    api_key: str,
    part: str,
    content: dict,
    audio_bytes: bytes,
    audio_mime_type: str,
    image_file_path: str | None = None,
) -> tuple[SpeakingGradeResult, int]:
    cfg = SPEAKING_PART_CONFIG.get(part)
    if not cfg:
        raise ValueError(f"Unsupported speaking part: {part}")

    client = genai.Client(api_key=api_key)
    max_score = cfg["max_score"]

    system_prompt = (
        f"You are an official TOEIC Speaking rater grading {cfg['name']}.\n"
        f"Listen carefully to the student's audio recording and evaluate it strictly.\n\n"
        f"Official Rubric:\n{cfg['rubric']}\n\n"
        f"Score MUST be an integer from 0 to {max_score}.\n"
        "Respond strictly matching the JSON schema. Transcribe accurately in `transcript` "
        "(write '(No speech detected)' if silent). Write all `*_feedback` fields clearly and constructively in Vietnamese "
        "(point out specific mispronounced words or grammar mistakes from the audio). "
        "Provide `sample_answer` in natural spoken English."
    )

    parts_list: list = [
        types.Part.from_bytes(data=audio_bytes, mime_type=audio_mime_type)
    ]

    if image_file_path:
        img_path = Path(image_file_path)
        if img_path.is_file():
            img_mime, _ = mimetypes.guess_type(img_path)
            parts_list.append(
                types.Part.from_bytes(
                    data=img_path.read_bytes(),
                    mime_type=img_mime or "image/jpeg",
                )
            )

    prompt_lines = [f"Task: {cfg['name']}"]
    for key, val in content.items():
        if val:
            prompt_lines.append(f"{key}: {val}")
    parts_list.append("\n".join(prompt_lines))

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=parts_list,
        config=types.GenerateContentConfig(
            system_instruction=system_prompt,
            response_mime_type="application/json",
            response_schema=SpeakingGradeResult,
            temperature=0.2,
        ),
    )

    result = SpeakingGradeResult.model_validate_json(response.text)
    if result.score > max_score:
        result.score = max_score
    return result, max_score