import { useCallback, useEffect, useState } from 'react';
import {
  createEmailItem,
  deleteWritingItem,
  fetchWritingItemDetail,
  fetchWritingItems,
  submitWritingItem,
} from '../api';
import type {
  EmailContent,
  EmailFeedback,
  PracticeAttempt,
  PracticeItem,
  PracticeItemDetail,
} from '../types';

const DRAFT_PREFIX = 'minilish_email_draft_';
const EMAIL_DURATION = 10 * 60; // 10 phút

function scoreStyle(score: number) {
  if (score === 4) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (score === 3) return 'bg-amber-100 text-amber-800 border-amber-300';
  return 'bg-rose-100 text-rose-800 border-rose-300';
}

export default function WritingEmail({ apiKey }: { apiKey: string }) {
  const [items, setItems] = useState<PracticeItem<EmailContent>[]>([]);
  const [active, setActive] = useState<PracticeItemDetail<EmailContent, EmailFeedback> | null>(null);
  const [mode, setMode] = useState<'practice' | 'create'>('practice');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form tạo đề
  const [title, setTitle] = useState('');
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [directionsRaw, setDirectionsRaw] = useState('');
  const [creating, setCreating] = useState(false);

  // Trạng thái làm bài
  const [responseText, setResponseText] = useState('');
  const [checkedDirs, setCheckedDirs] = useState<Record<number, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState(EMAIL_DURATION);
  const [timerRunning, setTimerRunning] = useState(false);
  const [grading, setGrading] = useState(false);
  const [latest, setLatest] = useState<PracticeAttempt<EmailFeedback> | null>(null);

  const selectItem = useCallback(async (id: number) => {
    setErrorMsg(null);
    setMode('practice');
    try {
      const detail = await fetchWritingItemDetail<EmailContent, EmailFeedback>(id);
      setActive(detail);
      setLatest(detail.attempts[0] ?? null);
      setResponseText(localStorage.getItem(`${DRAFT_PREFIX}${id}`) || '');
      setCheckedDirs({});
      setSecondsLeft(EMAIL_DURATION);
      setTimerRunning(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải đề Email.');
    }
  }, []);

  const loadList = useCallback(
    async (selectId?: number) => {
      try {
        const list = await fetchWritingItems<EmailContent>('w_email');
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
    fetchWritingItems<EmailContent>('w_email')
      .then(async (list) => {
        if (!isMounted) return;
        setItems(list);
        const firstId = list[0]?.id;
        if (firstId) {
          const detail = await fetchWritingItemDetail<EmailContent, EmailFeedback>(firstId);
          if (!isMounted) return;
          setActive(detail);
          setLatest(detail.attempts[0] ?? null);
          setResponseText(localStorage.getItem(`${DRAFT_PREFIX}${firstId}`) || '');
          setCheckedDirs({});
          setSecondsLeft(EMAIL_DURATION);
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
    const directions = directionsRaw
      .split('\n')
      .map((line) => line.replace(/^[-•*]\s*/, '').trim())
      .filter(Boolean);

    if (directions.length === 0) {
      setErrorMsg('Nhập ít nhất 1 dòng yêu cầu (Directions).');
      return;
    }

    setCreating(true);
    setErrorMsg(null);
    try {
      const created = await createEmailItem({
        title,
        sender,
        subject,
        email_body: emailBody,
        directions,
      });
      setTitle('');
      setSender('');
      setSubject('');
      setEmailBody('');
      setDirectionsRaw('');
      await loadList(created.id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo đề Email.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Xóa đề Email này và toàn bộ lịch sử làm bài?')) return;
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
    setResponseText(val);
    if (active) localStorage.setItem(`${DRAFT_PREFIX}${active.id}`, val);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!active || !responseText.trim()) return;
    if (!apiKey.trim()) {
      setErrorMsg('Vui lòng nhập Gemini API Key ở thanh trên cùng.');
      return;
    }

    setGrading(true);
    setTimerRunning(false);
    setErrorMsg(null);
    try {
      const attempt = await submitWritingItem<EmailFeedback>(
        active.id,
        responseText.trim(),
        apiKey.trim()
      );
      setLatest(attempt);
      setActive((prev) =>
        prev ? { ...prev, attempts: [attempt, ...prev.attempts] } : prev
      );
      localStorage.removeItem(`${DRAFT_PREFIX}${active.id}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi chấm điểm Email.');
    } finally {
      setGrading(false);
    }
  }

  const wordCount = responseText.trim() ? responseText.trim().split(/\s+/).length : 0;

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
          + Thêm đề Email (Q6–7)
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
          <h2 className="text-lg font-bold text-slate-800">Thêm đề TOEIC Writing Q6–7 (Email)</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Tên ngắn (VD: ETS Test 1 - Q6 Job Fair)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <input
              required
              value={sender}
              onChange={(e) => setSender(e.target.value)}
              placeholder="Người gửi (VD: hr@acmecorp.com)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Tiêu đề Email (Subject)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <textarea
            required
            rows={6}
            value={emailBody}
            onChange={(e) => setEmailBody(e.target.value)}
            placeholder="Dán nội dung Email gốc..."
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
          />

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              Yêu cầu phản hồi (Directions — mỗi dòng 1 ý)
            </label>
            <textarea
              required
              rows={3}
              value={directionsRaw}
              onChange={(e) => setDirectionsRaw(e.target.value)}
              placeholder={'Ask TWO questions about the schedule\nMake ONE suggestion for the venue'}
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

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
              {creating ? 'Đang lưu...' : 'Lưu đề Email'}
            </button>
          </div>
        </form>
      )}

      {/* PRACTICE MODE */}
      {mode === 'practice' && active && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Cột trái: Email gốc + Checklist Directions + Timer */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="space-y-1 text-sm">
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    {active.title}
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">From:</span>{' '}
                    <span className="text-slate-800">{active.content_json.sender}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-slate-500">Subject:</span>{' '}
                    <span className="font-semibold text-slate-900">
                      {active.content_json.subject}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(active.id)}
                  className="rounded-md px-2 py-1 text-xs text-rose-500 hover:bg-rose-50"
                >
                  Xóa
                </button>
              </div>

              <div className="whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {active.content_json.email_body}
              </div>

              {/* Directions Checklist */}
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                <div className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-800">
                  Directions (tích khi đã viết xong ý)
                </div>
                <div className="space-y-1.5">
                  {active.content_json.directions.map((dir, i) => (
                    <label
                      key={i}
                      className="flex cursor-pointer items-start gap-2 text-sm text-amber-950"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checkedDirs[i])}
                        onChange={() =>
                          setCheckedDirs((prev) => ({ ...prev, [i]: !prev[i] }))
                        }
                        className="mt-1 accent-amber-600"
                      />
                      <span className={checkedDirs[i] ? 'line-through opacity-60' : ''}>
                        {dir}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* 10-minute Timer */}
              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                <span
                  className={`font-mono font-bold ${
                    secondsLeft <= 60 ? 'text-rose-600 animate-pulse' : 'text-slate-700'
                  }`}
                >
                  ⏱ {Math.floor(secondsLeft / 60)}:
                  {String(secondsLeft % 60).padStart(2, '0')}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {timerRunning ? 'Tạm dừng' : 'Bấm giờ 10p'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(EMAIL_DURATION);
                    }}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50"
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Cột phải: Khung soạn Email + Feedback + History */}
          <div className="space-y-6 lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="mb-2 flex items-center justify-between">
                <label className="text-sm font-bold text-slate-800">
                  Soạn Email phản hồi
                </label>
                <span className="text-xs font-medium text-slate-500">{wordCount} từ</span>
              </div>

              <textarea
                rows={11}
                value={responseText}
                onChange={(e) => handleTextChange(e.target.value)}
                placeholder="Dear ...,&#10;&#10;Thank you for your email..."
                className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none"
              />

              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-slate-500">Nháp tự động lưu</span>
                <button
                  type="submit"
                  disabled={grading || !responseText.trim()}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {grading ? 'AI đang chấm...' : 'Nộp & Chấm điểm (0–4)'}
                </button>
              </div>
            </form>

            {latest && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Kết quả chấm điểm Q6–7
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
                    <h4 className="font-semibold text-slate-700">Hoàn thành yêu cầu (Directions)</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.task_completion_feedback}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-700">Ngữ pháp, Từ vựng & Giọng văn</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.grammar_vocab_feedback}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-slate-700">Bố cục & Liên kết</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.organization_feedback}
                    </p>
                  </div>
                  <div className="rounded-xl bg-indigo-50/70 p-4">
                    <h4 className="mb-1.5 font-semibold text-indigo-900">
                      Email mẫu tham khảo (4/4)
                    </h4>
                    <p className="whitespace-pre-line leading-relaxed text-indigo-950">
                      {latest.feedback_json.sample_response}
                    </p>
                  </div>
                </div>
              </div>
            )}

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
        </div>
      )}
    </div>
  );
}