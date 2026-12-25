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