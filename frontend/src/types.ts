export interface Submission {
  id: number;
  prompt_id: number;
  user_sentence: string;
  score: number;
  grammar_feedback: string;
  relevance_feedback: string;
  improved_sentences: string[];
  created_at: string;
}

export interface PromptItem {
  id: number;
  image_url: string;
  keyword_1: string;
  keyword_2: string;
  created_at: string;
}

export interface PromptDetail extends PromptItem {
  submissions: Submission[];
}

export type WritingLongPart = "w_email" | "w_essay";

export interface EmailContent {
  sender: string;
  subject: string;
  email_body: string;
  directions: string[];
}

export interface EssayContent {
  category: string;
  topic_prompt: string;
}

export interface EmailFeedback {
  score: number;
  task_completion_feedback: string;
  grammar_vocab_feedback: string;
  organization_feedback: string;
  sample_response: string;
}

export interface EssayFeedback {
  score: number;
  ideas_and_support_feedback: string;
  organization_feedback: string;
  grammar_vocab_feedback: string;
  sample_essay: string;
}

export interface PracticeAttempt<TFeedback = Record<string, unknown>> {
  id: number;
  item_id: number;
  user_text: string | null;
  audio_path: string | null;
  score: number;
  max_score: number;
  feedback_json: TFeedback;
  created_at: string;
}

export interface PracticeItem<TContent = Record<string, unknown>> {
  id: number;
  skill: string;
  part: string;
  title: string;
  content_json: TContent;
  media_url: string | null;
  created_at: string;
}

export interface PracticeItemDetail<
  TContent = Record<string, unknown>,
  TFeedback = Record<string, unknown>,
> extends PracticeItem<TContent> {
  attempts: PracticeAttempt<TFeedback>[];
}


export type SpeakingPart =
  | 's_read_aloud'
  | 's_describe_picture'
  | 's_respond_questions'
  | 's_respond_info'
  | 's_opinion';

export interface SpeakingContent {
  text?: string;
  notes?: string;
  scenario?: string;
  info_text?: string;
  question?: string;
  topic_prompt?: string;
  prep_seconds?: number;
  speak_seconds?: number;
}

export interface SpeakingFeedback {
  score: number;
  transcript: string;
  pronunciation_intonation_feedback: string;
  grammar_vocab_feedback: string;
  content_delivery_feedback: string;
  sample_answer: string;
}