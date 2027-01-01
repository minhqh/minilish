import type {
  EmailContent,
  EssayContent,
  PracticeAttempt,
  PracticeItem,
  PracticeItemDetail,
  PromptDetail,
  PromptItem,
  Submission,
  WritingLongPart,
  SpeakingContent,
  SpeakingFeedback,
  SpeakingPart,
} from "./types";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Lỗi HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchPrompts(): Promise<PromptItem[]> {
  const res = await fetch("/api/prompts");
  return handleResponse<PromptItem[]>(res);
}

export async function fetchPromptDetail(id: number): Promise<PromptDetail> {
  const res = await fetch(`/api/prompts/${id}`);
  return handleResponse<PromptDetail>(res);
}

export async function createPrompt(
  image: File,
  keyword1: string,
  keyword2: string,
): Promise<PromptItem> {
  const form = new FormData();
  form.append("image", image);
  form.append("keyword_1", keyword1);
  form.append("keyword_2", keyword2);

  const res = await fetch("/api/prompts", {
    method: "POST",
    body: form,
  });
  return handleResponse<PromptItem>(res);
}

export async function submitSentence(
  promptId: number,
  userSentence: string,
  apiKey: string,
): Promise<Submission> {
  const res = await fetch(`/api/prompts/${promptId}/submit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Gemini-Api-Key": apiKey,
    },
    body: JSON.stringify({ user_sentence: userSentence }),
  });
  return handleResponse<Submission>(res);
}

export async function fetchWritingItems<TContent>(
  part: WritingLongPart,
): Promise<PracticeItem<TContent>[]> {
  const res = await fetch(`/api/writing/items?part=${part}`);
  return handleResponse<PracticeItem<TContent>[]>(res);
}

export async function fetchWritingItemDetail<TContent, TFeedback>(
  id: number,
): Promise<PracticeItemDetail<TContent, TFeedback>> {
  const res = await fetch(`/api/writing/items/${id}`);
  return handleResponse<PracticeItemDetail<TContent, TFeedback>>(res);
}

export async function createEmailItem(payload: {
  title: string;
  sender: string;
  subject: string;
  email_body: string;
  directions: string[];
}): Promise<PracticeItem<EmailContent>> {
  const res = await fetch("/api/writing/email", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<PracticeItem<EmailContent>>(res);
}

export async function createEssayItem(payload: {
  title: string;
  category: string;
  topic_prompt: string;
}): Promise<PracticeItem<EssayContent>> {
  const res = await fetch("/api/writing/essay", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return handleResponse<PracticeItem<EssayContent>>(res);
}

export async function deleteWritingItem(id: number): Promise<void> {
  const res = await fetch(`/api/writing/items/${id}`, { method: "DELETE" });
  await handleResponse<{ deleted: boolean }>(res);
}

export async function submitWritingItem<TFeedback>(
  itemId: number,
  userText: string,
  apiKey: string,
): Promise<PracticeAttempt<TFeedback>> {
  const res = await fetch(`/api/writing/items/${itemId}/submit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Gemini-Api-Key": apiKey,
    },
    body: JSON.stringify({ user_text: userText }),
  });
  return handleResponse<PracticeAttempt<TFeedback>>(res);
}

export async function fetchSpeakingItems(
  part: SpeakingPart,
): Promise<PracticeItem<SpeakingContent>[]> {
  const res = await fetch(`/api/speaking/items?part=${part}`);
  return handleResponse<PracticeItem<SpeakingContent>[]>(res);
}

export async function fetchSpeakingItemDetail(
  id: number,
): Promise<PracticeItemDetail<SpeakingContent, SpeakingFeedback>> {
  const res = await fetch(`/api/speaking/items/${id}`);
  return handleResponse<PracticeItemDetail<SpeakingContent, SpeakingFeedback>>(
    res,
  );
}

export async function createSpeakingItem(payload: {
  part: SpeakingPart;
  title: string;
  content: SpeakingContent;
  image?: File | null;
}): Promise<PracticeItem<SpeakingContent>> {
  const form = new FormData();
  form.append("part", payload.part);
  form.append("title", payload.title);
  form.append("content_json", JSON.stringify(payload.content));
  if (payload.image) {
    form.append("image", payload.image);
  }
  const res = await fetch("/api/speaking/items", {
    method: "POST",
    body: form,
  });
  return handleResponse<PracticeItem<SpeakingContent>>(res);
}

export async function deleteSpeakingItem(id: number): Promise<void> {
  const res = await fetch(`/api/speaking/items/${id}`, { method: "DELETE" });
  await handleResponse<{ deleted: boolean }>(res);
}

export async function submitSpeakingAudio(
  itemId: number,
  audioBlob: Blob,
  apiKey: string,
): Promise<PracticeAttempt<SpeakingFeedback>> {
  const form = new FormData();
  form.append("audio", audioBlob, "recording.webm");
  const res = await fetch(`/api/speaking/items/${itemId}/submit`, {
    method: "POST",
    headers: { "X-Gemini-Api-Key": apiKey },
    body: form,
  });
  return handleResponse<PracticeAttempt<SpeakingFeedback>>(res);
}
