import type { PromptDetail, PromptItem, Submission } from './types';

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Lỗi HTTP ${res.status}`);
  }
  return res.json();
}

export async function fetchPrompts(): Promise<PromptItem[]> {
  const res = await fetch('/api/prompts');
  return handleResponse<PromptItem[]>(res);
}

export async function fetchPromptDetail(id: number): Promise<PromptDetail> {
  const res = await fetch(`/api/prompts/${id}`);
  return handleResponse<PromptDetail>(res);
}

export async function createPrompt(
  image: File,
  keyword1: string,
  keyword2: string
): Promise<PromptItem> {
  const form = new FormData();
  form.append('image', image);
  form.append('keyword_1', keyword1);
  form.append('keyword_2', keyword2);

  const res = await fetch('/api/prompts', {
    method: 'POST',
    body: form,
  });
  return handleResponse<PromptItem>(res);
}

export async function submitSentence(
  promptId: number,
  userSentence: string,
  apiKey: string
): Promise<Submission> {
  const res = await fetch(`/api/prompts/${promptId}/submit`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Gemini-Api-Key': apiKey,
    },
    body: JSON.stringify({ user_sentence: userSentence }),
  });
  return handleResponse<Submission>(res);
}