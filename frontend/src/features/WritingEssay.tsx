import { useCallback, useEffect, useState } from 'react';
import {
  createEssayItem,
  deleteWritingItem,
  fetchWritingItemDetail,
  fetchWritingItems,
  submitWritingItem,
} from '../api';
import type {
  EssayContent,
  EssayFeedback,
  PracticeAttempt,
  PracticeItem,
  PracticeItemDetail,
} from '../types';

const DRAFT_PREFIX = 'minilish_essay_draft_';
const ESSAY_DURATION = 30 * 60; // 30 phút

function scoreStyle(score: number) {
  if (score >= 4) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (score === 3) return 'bg-amber-100 text-amber-800 border-amber-300';
  return 'bg-rose-100 text-rose-800 border-rose-300';
}

export default function WritingEssay({ apiKey }: { apiKey: string }) {
  const [items, setItems] = useState<PracticeItem<EssayContent>[]>([]);
  const [active, setActive] = useState<PracticeItemDetail<EssayContent, EssayFeedback> | null>(null);
  const [mode, setMode] = useState<'practice' | 'create'>('practice');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form tạo đề
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Work & Career');
  const [topicPrompt, setTopicPrompt] = useState('');
  const [creating, setCreating] = useState(false);

  // Trạng thái làm bài
  const [essayText, setEssayText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(ESSAY_DURATION);
  const [timerRunning, setTimerRunning] = useState(false);
  const [grading, setGrading] = useState(false);
  const [latest, setLatest] = useState<PracticeAttempt<EssayFeedback> | null>(null);

  const selectItem = useCallback(async (id: number) => {
    setErrorMsg(null);
    setMode('practice');
    try {
      const detail = await fetchWritingItemDetail<EssayContent, EssayFeedback>(id);
      setActive(detail);
      setLatest(detail.attempts[0] ?? null);
      setEssayText(localStorage.getItem(`${DRAFT_PREFIX}${id}`) || '');
      setSecondsLeft(ESSAY_DURATION);
      setTimerRunning(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải đề Essay.');
    }
  }, []);

  const loadList = useCallback(
    async (selectId?: number) => {
      try {
        const list = await fetchWritingItems<EssayContent>('w_essay');
        setItems(list);
        const target = selectId ?? list[0]?.id;
        if (target) {
          await selectItem(target);
        } else {
          setActive(null);
          setMode('create');
        }
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được danh sách đề.');
      }
    },
    [selectItem]
  );

useEffect(() => {
    let isMounted = true;
    fetchWritingItems<EssayContent>('w_essay')
      .then(async (list) => {
        if (!isMounted) return;
        setItems(list);
        const firstId = list[0]?.id;
        if (firstId) {
          const detail = await fetchWritingItemDetail<EssayContent, EssayFeedback>(firstId);
          if (!isMounted) return;
          setActive(detail);
          setLatest(detail.attempts[0] ?? null);
          setEssayText(localStorage.getItem(`${DRAFT_PREFIX}${firstId}`) || '');
          setSecondsLeft(ESSAY_DURATION);
          setTimerRunning(false);
          setMode('practice');
        } else {
          setActive(null);
          setMode('create');
        }
      })
      .catch((err: unknown) => {
        if (!isMounted) return;
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được danh sách đề.');
      });
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning, secondsLeft]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await createEssayItem({
        title,
        category,
        topic_prompt: topicPrompt,
      });
      setTitle('');
      setTopicPrompt('');
      await loadList(created.id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo đề Essay.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Xóa đề Essay này và toàn bộ lịch sử làm bài?')) return;
    try {
      await deleteWritingItem(id);
      await loadList();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xóa đề.');
    }
  }

  function handleRandom() {
    if (items.length === 0) return;
    const pool = items.length > 1 && active ? items.filter((x) => x.id !== active.id) : items;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    selectItem(chosen.id);
  }

  function handleTextChange(val: string) {
    setEssayText(val);
    if (active) localStorage.setItem(`${DRAFT_PREFIX}${active.id}`, val);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !essayText.trim()) return;
    if (!apiKey.trim()) {
      setErrorMsg('Vui lòng nhập Gemini API Key ở thanh trên cùng.');
      return;
    }

    setGrading(true);
    setTimerRunning(false);
    setErrorMsg(null);
    try {
      const attempt = await submitWritingItem<EssayFeedback>(
        active.id,
        essayText.trim(),
        apiKey.trim()
      );
      setLatest(attempt);
      setActive((prev) =>
        prev ? { ...prev, attempts: [attempt, ...prev.attempts] } : prev
      );
      localStorage.removeItem(`${DRAFT_PREFIX}${active.id}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi chấm điểm Essay.');
    } finally {
      setGrading(false);
    }
  }

  const wordCount = essayText.trim() ? essayText.trim().split(/\s+/).length : 0;

  return (
    <div>
      {/* Action Bar */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          onClick={() => {
            setMode('create');
            setErrorMsg(null);
          }}
          className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
            mode === 'create'
              ? 'bg-indigo-600 text-white'
              : 'border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50'
          }`}
        >
          + Thêm đề Essay (Q8)
        </button>

        {items.length > 0 && (
          <button
            onClick={handleRandom}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            🎲 Bốc ngẫu nhiên
          </button>
        )}
      </div>

      {/* Quick Jump List */}
      {items.length > 0 && (
        <div className="mb-6 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5">
          {items.map((item, idx) => {
            const isSelected = mode === 'practice' && active?.id === item.id;
            return (
              <button
                key={item.id}
                onClick={() => selectItem(item.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  isSelected
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                #{items.length - idx} · {item.title}
              </button>
            );
          })}
        </div>
      )}

      {errorMsg && (
        <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* CREATE MODE */}
      {mode === 'create' && (
        <form
          onSubmit={handleCreate}
          className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-slate-800">
            Thêm đề TOEIC Writing Q8 (Opinion Essay)
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên ngắn (VD: ETS Test 1 - Remote Work)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Chủ đề (Work, Education, Technology...)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <textarea
            required
            rows={5}
            value={topicPrompt}
            onChange={(e) => setTopicPrompt(e.target.value)}
            placeholder="Dán câu hỏi Opinion Essay..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <div className="flex justify-end gap-2 pt-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => setMode('practice')}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
              >
                Quay lại
              </button>
            )}
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {creating ? 'Đang lưu...' : 'Lưu đề Essay'}
            </button>
          </div>
        </form>
      )}

      {/* PRACTICE MODE */}
      {mode === 'practice' && active && (
        <div className="space-y-6">
          {/* Prompt Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  {active.content_json.category}
                </span>
                <span className="text-sm font-bold text-slate-800">{active.title}</span>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(active.id)}
                className="rounded-md px-2 py-1 text-xs text-rose-500 hover:bg-rose-50"
              >
                Xóa
              </button>
            </div>

            <p className="whitespace-pre-line text-base leading-relaxed text-slate-800">
              {active.content_json.topic_prompt}
            </p>

            {/* 30-minute Timer */}
            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
              <span
                className={`font-mono font-bold ${
                  secondsLeft <= 120 ? 'text-rose-600 animate-pulse' : 'text-slate-700'
                }`}
              >
                ⏱ {Math.floor(secondsLeft / 60)}:
                {String(secondsLeft % 60).padStart(2, '0')}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {timerRunning ? 'Tạm dừng' : 'Bấm giờ 30p'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setSecondsLeft(ESSAY_DURATION);
                  }}
                  className="rounded-md border border-slate-200 px-3 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          {/* Essay Editor */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
          >
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-bold text-slate-800">
                Bài luận của bạn (Khuyến nghị ≥ 300 từ)
              </label>
              <span
                className={`rounded-md px-2.5 py-0.5 text-xs font-bold ${
                  wordCount >= 300
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {wordCount} / 300 từ
              </span>
            </div>

            <textarea
              rows={14}
              value={essayText}
              onChange={(e) => handleTextChange(e.target.value)}
              placeholder="Write your opinion essay here with clear reasons and specific examples..."
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none"
            />

            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-slate-500">Nháp tự động lưu vào localStorage</span>
              <button
                type="submit"
                disabled={grading || !essayText.trim()}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {grading ? 'AI đang chấm...' : 'Nộp & Chấm điểm (0–5)'}
              </button>
            </div>
          </form>

          {/* Latest Feedback */}
          {latest && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Kết quả chấm điểm Q8
                </span>
                <span
                  className={`rounded-xl border px-3.5 py-1 text-lg font-extrabold ${scoreStyle(
                    latest.score
                  )}`}
                >
                  {latest.score} / {latest.max_score}
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <h4 className="font-semibold text-slate-700">Luận điểm & Dẫn chứng</h4>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    {latest.feedback_json.ideas_and_support_feedback}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-slate-700">Bố cục & Tính mạch lạc</h4>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    {latest.feedback_json.organization_feedback}
                  </p>
                </div>
                <div>
                  <h4 className="font-semibold text-slate-700">Ngữ pháp & Từ vựng</h4>
                  <p className="mt-0.5 leading-relaxed text-slate-600">
                    {latest.feedback_json.grammar_vocab_feedback}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50/70 p-4">
                  <h4 className="mb-1.5 font-semibold text-indigo-900">
                    Bài luận mẫu tham khảo (5/5)
                  </h4>
                  <p className="whitespace-pre-line leading-relaxed text-indigo-950">
                    {latest.feedback_json.sample_essay}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* History */}
          {active.attempts.length > 1 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="mb-3 text-sm font-bold text-slate-700">
                Lịch sử các lần viết ({active.attempts.length})
              </h3>
              <div className="space-y-2">
                {active.attempts.map((att) => (
                  <div
                    key={att.id}
                    onClick={() => setLatest(att)}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 hover:border-indigo-200"
                  >
                    <p className="line-clamp-1 text-sm text-slate-700">{att.user_text}</p>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold ${scoreStyle(
                        att.score
                      )}`}
                    >
                      {att.score}/{att.max_score}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}