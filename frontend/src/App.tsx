import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createPrompt,
  fetchPromptDetail,
  fetchPrompts,
  submitSentence,
} from "./api";
import type { PromptDetail, PromptItem, Submission } from "./types";
import WritingEmail from "./features/WritingEmail";
import WritingEssay from "./features/WritingEssay";
import SpeakingPractice from './features/SpeakingPractice';

type ActiveTab = 'p1' | 'email' | 'essay' | 'speaking';

const API_KEY_STORAGE = "minilish_gemini_api_key";
const DRAFT_PREFIX = "minilish_draft_";
const EXAM_DURATION = 8 * 60; // 8 phút = 480 giây

type Mode = "practice" | "create" | "exam";

interface BatchItem {
  id: string;
  file: File;
  previewUrl: string;
  kw1: string;
  kw2: string;
}

interface ExamResultItem {
  prompt: PromptItem;
  userSentence: string;
  submission: Submission | null;
  error?: string;
}

function scoreBadgeStyle(score: number) {
  if (score === 3) return "bg-emerald-100 text-emerald-800 border-emerald-300";
  if (score === 2) return "bg-amber-100 text-amber-800 border-amber-300";
  return "bg-rose-100 text-rose-800 border-rose-300";
}

// Tự tách 2 từ khóa nếu tên file có dạng: keyword1_keyword2.jpg hoặc keyword1-keyword2.png
function parseKeywordsFromFilename(filename: string): [string, string] {
  const base = filename.replace(/\.[^/.]+$/, "").trim();
  const parts = base.split(/[_-]+/).filter(Boolean);
  if (
    parts.length === 2 &&
    /^[a-zA-Z]+$/.test(parts[0]) &&
    /^[a-zA-Z]+$/.test(parts[1])
  ) {
    return [parts[0].toLowerCase(), parts[1].toLowerCase()];
  }
  return ["", ""];
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function App() {
  // LocalStorage API Key
  const [apiKey, setApiKey] = useState<string>(
    () => localStorage.getItem(API_KEY_STORAGE) || "",
  );
  const [showKey, setShowKey] = useState(false);

  // Navigation & Prompts
  const [mode, setMode] = useState<Mode>("practice");
  const [prompts, setPrompts] = useState<PromptItem[]>([]);
  const [activePrompt, setActivePrompt] = useState<PromptDetail | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Batch Create State
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");

  // Single Practice State
  const [sentence, setSentence] = useState("");
  const [grading, setGrading] = useState(false);
  const [latestResult, setLatestResult] = useState<Submission | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(90);
  const [timerRunning, setTimerRunning] = useState(false);

  // 5-Question Exam Mode State
  const [examQueue, setExamQueue] = useState<PromptItem[]>([]);
  const [examIndex, setExamIndex] = useState(0);
  const [examDrafts, setExamDrafts] = useState<Record<number, string>>({});
  const [examSecondsLeft, setExamSecondsLeft] = useState(EXAM_DURATION);
  const [examRunning, setExamRunning] = useState(false);
  const [examGrading, setExamGrading] = useState(false);
  const [examProgress, setExamProgress] = useState("");
  const [examResults, setExamResults] = useState<ExamResultItem[] | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("p1");

  const selectPrompt = useCallback(async (id: number) => {
    setErrorMsg(null);
    setMode("practice");
    try {
      const detail = await fetchPromptDetail(id);
      setActivePrompt(detail);
      setLatestResult(detail.submissions[0] ?? null);
      setSentence(localStorage.getItem(`${DRAFT_PREFIX}${id}`) || "");
      setSecondsLeft(90);
      setTimerRunning(false);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi tải chi tiết đề.");
    }
  }, []);

  const loadPrompts = useCallback(
    async (selectId?: number) => {
      try {
        const list = await fetchPrompts();
        setPrompts(list);
        const targetId = selectId ?? list[0]?.id;
        if (targetId) {
          await selectPrompt(targetId);
        } else {
          setMode("create");
        }
      } catch (err: unknown) {
        setErrorMsg(
          err instanceof Error ? err.message : "Không tải được danh sách đề.",
        );
      }
    },
    [selectPrompt],
  );

  // Nộp & chấm toàn bộ bộ 5 câu
  const handleFinishExam = useCallback(async () => {
    if (examGrading || examQueue.length === 0) return;
    if (!apiKey.trim()) {
      setErrorMsg(
        "Vui lòng nhập Gemini API Key ở thanh trên cùng trước khi nộp bài.",
      );
      return;
    }

    setExamRunning(false);
    setExamGrading(true);
    setErrorMsg(null);

    const results: ExamResultItem[] = [];
    for (let i = 0; i < examQueue.length; i++) {
      const item = examQueue[i];
      const text = (examDrafts[item.id] || "").trim();
      setExamProgress(`Đang chấm câu ${i + 1}/${examQueue.length}...`);

      if (!text) {
        results.push({
          prompt: item,
          userSentence: "",
          submission: null,
          error: "Bỏ trống (0 điểm)",
        });
        continue;
      }

      try {
        const sub = await submitSentence(item.id, text, apiKey.trim());
        results.push({ prompt: item, userSentence: text, submission: sub });
      } catch (err: unknown) {
        results.push({
          prompt: item,
          userSentence: text,
          submission: null,
          error: err instanceof Error ? err.message : "Lỗi chấm câu này",
        });
      }
    }

    setExamResults(results);
    setExamGrading(false);
    setExamProgress("");
  }, [apiKey, examDrafts, examGrading, examQueue]);

  const finishExamRef = useRef(handleFinishExam);
  useEffect(() => {
    finishExamRef.current = handleFinishExam;
  }, [handleFinishExam]);

  useEffect(() => {
    localStorage.setItem(API_KEY_STORAGE, apiKey);
  }, [apiKey]);

  // Initial load
  useEffect(() => {
    let active = true;
    fetchPrompts()
      .then(async (list) => {
        if (!active) return;
        setPrompts(list);
        const firstId = list[0]?.id;
        if (firstId) {
          const detail = await fetchPromptDetail(firstId);
          if (!active) return;
          setActivePrompt(detail);
          setLatestResult(detail.submissions[0] ?? null);
          setSentence(localStorage.getItem(`${DRAFT_PREFIX}${firstId}`) || "");
          setMode("practice");
        } else {
          setMode("create");
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error ? err.message : "Không tải được danh sách đề.",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  // Single practice timer
  useEffect(() => {
    if (!timerRunning || secondsLeft <= 0) return;
    const id = setInterval(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning, secondsLeft]);

  // 8-minute exam timer (tự nộp khi hết giờ)
  useEffect(() => {
    if (!examRunning) return;
    const id = setInterval(() => {
      setExamSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          finishExamRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [examRunning]);

  // Hỗ trợ dán ảnh từ Clipboard (Ctrl+V) khi đang ở màn hình Tạo đề
  const appendFilesToBatch = useCallback((files: File[]) => {
    const imageFiles = files.filter((f) => f.type.startsWith("image/"));
    if (imageFiles.length === 0) return;
    const added: BatchItem[] = imageFiles.map((file) => {
      const [kw1, kw2] = parseKeywordsFromFilename(file.name);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        kw1,
        kw2,
      };
    });
    setBatchItems((prev) => [...prev, ...added]);
  }, []);

  useEffect(() => {
    if (mode !== "create") return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.files;
      if (items && items.length > 0) {
        appendFilesToBatch(Array.from(items));
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [mode, appendFilesToBatch]);

  function removeBatchItem(id: string) {
    setBatchItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  }

  function updateBatchKeyword(id: string, field: "kw1" | "kw2", value: string) {
    setBatchItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)),
    );
  }

  async function handleBatchSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (batchItems.length === 0) return;

    const incomplete = batchItems.find((x) => !x.kw1.trim() || !x.kw2.trim());
    if (incomplete) {
      setErrorMsg("Vui lòng điền đủ 2 từ khóa cho tất cả ảnh trước khi lưu.");
      return;
    }

    setUploading(true);
    setErrorMsg(null);
    let lastCreatedId: number | undefined;

    try {
      for (let i = 0; i < batchItems.length; i++) {
        const item = batchItems[i];
        setUploadProgress(`Đang lưu đề ${i + 1}/${batchItems.length}...`);
        const created = await createPrompt(
          item.file,
          item.kw1.trim(),
          item.kw2.trim(),
        );
        lastCreatedId = created.id;
        URL.revokeObjectURL(item.previewUrl);
      }
      setBatchItems([]);
      setUploadProgress("");
      await loadPrompts(lastCreatedId);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Lỗi khi tải lên hàng loạt.",
      );
    } finally {
      setUploading(false);
    }
  }

  // Bốc 1 câu ngẫu nhiên
  function handlePickRandomOne() {
    if (prompts.length === 0) return;
    const pool =
      prompts.length > 1 && activePrompt
        ? prompts.filter((p) => p.id !== activePrompt.id)
        : prompts;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    selectPrompt(chosen.id);
  }

  // Bắt đầu bộ 5 câu (8 phút)
  function handleStartExam() {
    if (prompts.length === 0) return;
    setErrorMsg(null);
    const selected = shuffleArray(prompts).slice(0, 5);
    setExamQueue(selected);
    setExamIndex(0);
    setExamDrafts({});
    setExamResults(null);
    setExamSecondsLeft(EXAM_DURATION);
    setExamRunning(true);
    setTimerRunning(false);
    setMode("exam");
  }

  function handleSentenceChange(val: string) {
    setSentence(val);
    if (activePrompt) {
      localStorage.setItem(`${DRAFT_PREFIX}${activePrompt.id}`, val);
    }
  }

  async function handleGradeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activePrompt || !sentence.trim()) return;
    if (!apiKey.trim()) {
      setErrorMsg(
        "Vui lòng nhập Gemini API Key ở thanh trên cùng trước khi chấm.",
      );
      return;
    }

    setGrading(true);
    setErrorMsg(null);
    setTimerRunning(false);
    try {
      const sub = await submitSentence(
        activePrompt.id,
        sentence.trim(),
        apiKey.trim(),
      );
      setLatestResult(sub);
      setActivePrompt((prev) =>
        prev ? { ...prev, submissions: [sub, ...prev.submissions] } : prev,
      );
      localStorage.removeItem(`${DRAFT_PREFIX}${activePrompt.id}`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Lỗi khi chấm điểm.");
    } finally {
      setGrading(false);
    }
  }

  // Kiểm tra từ khóa cho câu hiện tại (dùng chung cho Practice & Exam)
  const currentPromptForMatch =
    mode === "exam" ? (examQueue[examIndex] ?? null) : activePrompt;
  const currentTextForMatch =
    mode === "exam" && currentPromptForMatch
      ? examDrafts[currentPromptForMatch.id] || ""
      : sentence;

  const keywordMatch = useMemo(() => {
    if (!currentPromptForMatch) return { k1: false, k2: false };
    const lower = currentTextForMatch.toLowerCase();
    const stem1 = currentPromptForMatch.keyword_1.toLowerCase().slice(0, 4);
    const stem2 = currentPromptForMatch.keyword_2.toLowerCase().slice(0, 4);
    return {
      k1: stem1.length > 0 && lower.includes(stem1),
      k2: stem2.length > 0 && lower.includes(stem2),
    };
  }, [currentPromptForMatch, currentTextForMatch]);

  const examTotalScore = useMemo(() => {
    if (!examResults) return 0;
    return examResults.reduce((sum, r) => sum + (r.submission?.score ?? 0), 0);
  }, [examResults]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 shadow-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-indigo-600 px-2.5 py-1 text-sm font-bold tracking-wide text-white">
              minilish
            </span>
            <span className="text-sm font-medium text-slate-500">
              TOEIC Writing ({prompts.length} đề Q1–5)
            </span>
          </div>

          <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-md">
            <input
              type={showKey ? "text" : "password"}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Nhập Gemini API Key (lưu localStorage)..."
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
            >
              {showKey ? "Ẩn" : "Hiện"}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* Thanh chuyển Part */}
        <div className="mb-6 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xs">
          {[
            { id: "p1" as const, label: `Q1–5 · Picture (${prompts.length})` },
            { id: "email" as const, label: "Q6–7 · Email" },
            { id: "essay" as const, label: "Q8 · Essay" },
            { id: 'speaking' as const, label: '🎙 Speaking (Q1–11)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setExamRunning(false);
                setErrorMsg(null);
              }}
              className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "email" && <WritingEmail apiKey={apiKey} />}
        {activeTab === "essay" && <WritingEssay apiKey={apiKey} />}
        {activeTab === 'speaking' && <SpeakingPractice apiKey={apiKey} />}

        {activeTab === "p1" && (
          <>
            {/* Action & Mode Bar */}
            <div className="mb-6 flex flex-wrap items-center gap-2">
              <button
                onClick={() => {
                  setMode("create");
                  setExamRunning(false);
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  mode === "create"
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50"
                }`}
              >
                + Thêm nhiều đề
              </button>

              {prompts.length > 0 && (
                <>
                  <button
                    onClick={handlePickRandomOne}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    🎲 Bốc 1 câu ngẫu nhiên
                  </button>

                  <button
                    onClick={handleStartExam}
                    className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                      mode === "exam"
                        ? "bg-amber-600 text-white shadow-xs"
                        : "border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    }`}
                  >
                    ⏱ Thi thử {Math.min(5, prompts.length)} câu (8 phút)
                  </button>
                </>
              )}
            </div>

            {/* Prompt Quick-Jump List (hiện khi không trong lúc thi thử) */}
            {mode !== "exam" && prompts.length > 0 && (
              <div className="mb-6 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5">
                {prompts.map((p, idx) => {
                  const active =
                    mode === "practice" && activePrompt?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => selectPrompt(p.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        active
                          ? "bg-slate-800 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      #{prompts.length - idx} · {p.keyword_1} / {p.keyword_2}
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

            {/* ==================== MODE 1: BATCH CREATE ==================== */}
            {mode === "create" && (
              <form
                onSubmit={handleBatchSubmit}
                className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-slate-800">
                      Thêm nhiều đề cùng lúc
                    </h2>
                    <p className="text-xs text-slate-500">
                      Chọn nhiều ảnh một lúc hoặc nhấn{" "}
                      <kbd className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">
                        Ctrl+V
                      </kbd>{" "}
                      để dán ảnh. Tên file dạng{" "}
                      <code className="text-indigo-600">tu1_tu2.jpg</code> sẽ tự
                      điền từ khóa.
                    </p>
                  </div>

                  <label className="cursor-pointer rounded-lg bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100">
                    + Chọn ảnh từ máy
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={(e) => {
                        if (e.target.files) {
                          appendFilesToBatch(Array.from(e.target.files));
                          e.target.value = "";
                        }
                      }}
                      className="hidden"
                    />
                  </label>
                </div>

                {batchItems.length === 0 ? (
                  <div className="flex h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 text-center">
                    <p className="text-sm font-medium text-slate-600">
                      Chưa có ảnh nào trong hàng đợi
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      Bấm &ldquo;+ Chọn ảnh từ máy&rdquo; (chọn nhiều file) hoặc
                      dán ảnh trực tiếp bằng Ctrl+V
                    </p>
                  </div>
                ) : (
                  <div className="mb-5 space-y-3">
                    {batchItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="flex flex-col items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:flex-row"
                      >
                        <span className="text-xs font-bold text-slate-400">
                          #{idx + 1}
                        </span>
                        <img
                          src={item.previewUrl}
                          alt="Preview"
                          className="h-16 w-24 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
                        />
                        <div className="grid w-full flex-1 grid-cols-2 gap-2">
                          <input
                            type="text"
                            required
                            value={item.kw1}
                            onChange={(e) =>
                              updateBatchKeyword(item.id, "kw1", e.target.value)
                            }
                            placeholder="Từ khóa 1 (VD: woman)"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            required
                            value={item.kw2}
                            onChange={(e) =>
                              updateBatchKeyword(item.id, "kw2", e.target.value)
                            }
                            placeholder="Từ khóa 2 (VD: examine)"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeBatchItem(item.id)}
                          className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-100"
                        >
                          Xóa
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                  <span className="text-xs font-medium text-indigo-600">
                    {uploadProgress}
                  </span>
                  <div className="flex gap-2">
                    {prompts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setMode("practice")}
                        className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Quay lại luyện tập
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={uploading || batchItems.length === 0}
                      className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {uploading
                        ? "Đang lưu..."
                        : `Lưu tất cả (${batchItems.length} đề)`}
                    </button>
                  </div>
                </div>
              </form>
            )}

            {/* ==================== MODE 2: 5-QUESTION EXAM ==================== */}
            {mode === "exam" && examQueue.length > 0 && (
              <div>
                {/* Exam Header Bar */}
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    {examQueue.map((q, idx) => {
                      const answered = Boolean((examDrafts[q.id] || "").trim());
                      const isCurrent = !examResults && examIndex === idx;
                      return (
                        <button
                          key={q.id}
                          type="button"
                          disabled={Boolean(examResults)}
                          onClick={() => setExamIndex(idx)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            isCurrent
                              ? "bg-amber-600 text-white"
                              : answered
                                ? "bg-emerald-600 text-white"
                                : "border border-slate-300 bg-white text-slate-700"
                          }`}
                        >
                          Câu {idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-4">
                    {!examResults && (
                      <span
                        className={`font-mono text-base font-bold ${
                          examSecondsLeft <= 60
                            ? "animate-pulse text-rose-600"
                            : "text-slate-800"
                        }`}
                      >
                        ⏱ {Math.floor(examSecondsLeft / 60)}:
                        {String(examSecondsLeft % 60).padStart(2, "0")}
                      </span>
                    )}

                    {!examResults ? (
                      <button
                        type="button"
                        disabled={examGrading}
                        onClick={handleFinishExam}
                        className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {examGrading
                          ? examProgress || "Đang chấm..."
                          : `Nộp cả ${examQueue.length} câu`}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStartExam}
                        className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700"
                      >
                        Thi bộ 5 câu mới
                      </button>
                    )}
                  </div>
                </div>

                {/* Exam Results Summary OR Active Question */}
                {examResults ? (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                      <div>
                        <h2 className="text-xl font-bold text-slate-800">
                          Tổng kết bài thi thử TOEIC Writing Q1–5
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                          Toàn bộ bài làm đã được lưu vào lịch sử từng đề để bạn
                          ôn lại.
                        </p>
                      </div>
                      <div className="rounded-2xl bg-indigo-50 px-5 py-3 text-center">
                        <div className="text-xs font-semibold uppercase text-indigo-500">
                          Tổng điểm
                        </div>
                        <div className="text-2xl font-extrabold text-indigo-700">
                          {examTotalScore} / {examResults.length * 3}
                        </div>
                      </div>
                    </div>

                    {examResults.map((res, idx) => (
                      <div
                        key={res.prompt.id}
                        className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs md:grid-cols-12"
                      >
                        <div className="md:col-span-4">
                          <img
                            src={res.prompt.image_url}
                            alt={`Câu ${idx + 1}`}
                            className="max-h-48 w-full rounded-xl bg-slate-900 object-contain"
                          />
                          <div className="mt-2 text-center text-xs font-bold text-slate-700">
                            Câu {idx + 1}: {res.prompt.keyword_1} /{" "}
                            {res.prompt.keyword_2}
                          </div>
                        </div>

                        <div className="space-y-2.5 md:col-span-8">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-800">
                              {res.userSentence
                                ? `“${res.userSentence}”`
                                : "(Không trả lời)"}
                            </p>
                            <span
                              className={`shrink-0 rounded-lg border px-3 py-1 text-sm font-extrabold ${scoreBadgeStyle(
                                res.submission?.score ?? 0,
                              )}`}
                            >
                              {res.submission?.score ?? 0} / 3
                            </span>
                          </div>

                          {res.submission ? (
                            <div className="space-y-2 text-sm text-slate-600">
                              <p>
                                <strong className="text-slate-700">
                                  Ngữ pháp:
                                </strong>{" "}
                                {res.submission.grammar_feedback}
                              </p>
                              <p>
                                <strong className="text-slate-700">
                                  Độ khớp ảnh:
                                </strong>{" "}
                                {res.submission.relevance_feedback}
                              </p>
                              {res.submission.improved_sentences.length > 0 && (
                                <div className="rounded-lg bg-indigo-50/70 p-2.5 text-indigo-950">
                                  <span className="font-semibold">
                                    Câu mẫu:{" "}
                                  </span>
                                  {res.submission.improved_sentences.join(
                                    " | ",
                                  )}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-sm text-rose-600">{res.error}</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  (() => {
                    const currentQ = examQueue[examIndex];
                    const currentAns = examDrafts[currentQ.id] || "";
                    return (
                      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="lg:col-span-5">
                          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                            <div className="flex items-center justify-center bg-slate-900">
                              <img
                                src={currentQ.image_url}
                                alt={`Câu ${examIndex + 1}`}
                                className="max-h-80 w-full object-contain"
                              />
                            </div>
                            <div className="p-4">
                              <div className="mb-2 text-xs font-semibold uppercase text-slate-400">
                                Câu {examIndex + 1}/{examQueue.length} · Từ khóa
                                bắt buộc
                              </div>
                              <div className="flex items-center justify-center gap-3 rounded-xl bg-slate-100 py-3">
                                <span
                                  className={`rounded-lg px-3.5 py-1.5 text-base font-bold ${
                                    keywordMatch.k1
                                      ? "bg-emerald-600 text-white"
                                      : "bg-white text-slate-800 shadow-2xs"
                                  }`}
                                >
                                  {currentQ.keyword_1}
                                </span>
                                <span className="text-slate-400">/</span>
                                <span
                                  className={`rounded-lg px-3.5 py-1.5 text-base font-bold ${
                                    keywordMatch.k2
                                      ? "bg-emerald-600 text-white"
                                      : "bg-white text-slate-800 shadow-2xs"
                                  }`}
                                >
                                  {currentQ.keyword_2}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="lg:col-span-7">
                          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                            <label className="mb-2 block text-sm font-bold text-slate-800">
                              Nhập câu trả lời cho Câu {examIndex + 1}
                            </label>
                            <textarea
                              rows={4}
                              value={currentAns}
                              onChange={(e) =>
                                setExamDrafts((prev) => ({
                                  ...prev,
                                  [currentQ.id]: e.target.value,
                                }))
                              }
                              placeholder={`Viết 1 câu chứa "${currentQ.keyword_1}" và "${currentQ.keyword_2}"...`}
                              className="w-full rounded-xl border border-slate-300 p-3 text-base leading-relaxed focus:border-amber-500 focus:outline-none"
                            />

                            <div className="mt-4 flex items-center justify-between">
                              <button
                                type="button"
                                disabled={examIndex === 0}
                                onClick={() =>
                                  setExamIndex((i) => Math.max(0, i - 1))
                                }
                                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                              >
                                ← Câu trước
                              </button>

                              {examIndex < examQueue.length - 1 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExamIndex((i) =>
                                      Math.min(examQueue.length - 1, i + 1),
                                    )
                                  }
                                  className="rounded-lg bg-slate-800 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-900"
                                >
                                  Câu tiếp theo →
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={examGrading}
                                  onClick={handleFinishExam}
                                  className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                  Hoàn thành & Chấm điểm
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>
            )}

            {/* ==================== MODE 3: SINGLE PRACTICE ==================== */}
            {mode === "practice" && activePrompt && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Left Column: Picture + Keywords + Timer */}
                <div className="lg:col-span-5">
                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                    <div className="flex items-center justify-center bg-slate-900">
                      <img
                        src={activePrompt.image_url}
                        alt="TOEIC Prompt"
                        className="max-h-80 w-full object-contain"
                      />
                    </div>

                    <div className="p-4">
                      <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Từ khóa bắt buộc
                      </div>
                      <div className="flex items-center justify-center gap-3 rounded-xl bg-slate-100 py-3">
                        <span
                          className={`rounded-lg px-3.5 py-1.5 text-base font-bold transition ${
                            keywordMatch.k1
                              ? "bg-emerald-600 text-white"
                              : "bg-white text-slate-800 shadow-2xs"
                          }`}
                        >
                          {activePrompt.keyword_1}
                        </span>
                        <span className="text-slate-400">/</span>
                        <span
                          className={`rounded-lg px-3.5 py-1.5 text-base font-bold transition ${
                            keywordMatch.k2
                              ? "bg-emerald-600 text-white"
                              : "bg-white text-slate-800 shadow-2xs"
                          }`}
                        >
                          {activePrompt.keyword_2}
                        </span>
                      </div>

                      {/* Optional Exam Timer */}
                      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-sm">
                        <span className="font-mono font-semibold text-slate-600">
                          ⏱ {Math.floor(secondsLeft / 60)}:
                          {String(secondsLeft % 60).padStart(2, "0")}
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => setTimerRunning((r) => !r)}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {timerRunning ? "Tạm dừng" : "Bấm giờ 90s"}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setTimerRunning(false);
                              setSecondsLeft(90);
                            }}
                            className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-slate-50"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: Writing Input + AI Feedback + History */}
                <div className="space-y-6 lg:col-span-7">
                  <form
                    onSubmit={handleGradeSubmit}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <label className="text-sm font-bold text-slate-800">
                        Viết 1 câu duy nhất mô tả bức ảnh
                      </label>
                      <span className="text-xs text-slate-400">
                        {sentence.trim()
                          ? `${sentence.trim().split(/\s+/).length} từ`
                          : "0 từ"}
                      </span>
                    </div>

                    <textarea
                      rows={3}
                      value={sentence}
                      onChange={(e) => handleSentenceChange(e.target.value)}
                      placeholder={`Ví dụ: The ${activePrompt.keyword_1} is ...`}
                      className="w-full rounded-xl border border-slate-300 p-3 text-base leading-relaxed focus:border-indigo-500 focus:outline-none"
                    />

                    <div className="mt-3 flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        Nháp tự động lưu vào localStorage
                      </span>
                      <button
                        type="submit"
                        disabled={grading || !sentence.trim()}
                        className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-50"
                      >
                        {grading ? "AI đang chấm..." : "Nộp & Chấm điểm"}
                      </button>
                    </div>
                  </form>

                  {/* Latest Grade Card */}
                  {latestResult && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                        <div>
                          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                            Kết quả chấm gần nhất
                          </span>
                          <p className="mt-1 font-medium text-slate-800">
                            “{latestResult.user_sentence}”
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-xl border px-3.5 py-1.5 text-lg font-extrabold ${scoreBadgeStyle(
                            latestResult.score,
                          )}`}
                        >
                          {latestResult.score} / 3
                        </span>
                      </div>

                      <div className="space-y-3 text-sm">
                        <div>
                          <h4 className="font-semibold text-slate-700">
                            Ngữ pháp & Từ loại
                          </h4>
                          <p className="mt-0.5 leading-relaxed text-slate-600">
                            {latestResult.grammar_feedback}
                          </p>
                        </div>

                        <div>
                          <h4 className="font-semibold text-slate-700">
                            Độ khớp ảnh & Từ khóa
                          </h4>
                          <p className="mt-0.5 leading-relaxed text-slate-600">
                            {latestResult.relevance_feedback}
                          </p>
                        </div>

                        {latestResult.improved_sentences.length > 0 && (
                          <div className="rounded-xl bg-indigo-50/70 p-3.5">
                            <h4 className="mb-1.5 font-semibold text-indigo-900">
                              Câu mẫu gợi ý đạt điểm tối đa
                            </h4>
                            <ul className="list-inside list-disc space-y-1 text-indigo-950">
                              {latestResult.improved_sentences.map((s, i) => (
                                <li key={i}>{s}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Submission History */}
                  {activePrompt.submissions.length > 1 && (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                      <h3 className="mb-3 text-sm font-bold text-slate-700">
                        Lịch sử các lần viết ({activePrompt.submissions.length})
                      </h3>
                      <div className="space-y-2.5">
                        {activePrompt.submissions.slice(1).map((sub) => (
                          <div
                            key={sub.id}
                            onClick={() => setLatestResult(sub)}
                            className="cursor-pointer rounded-xl border border-slate-100 bg-slate-50 p-3 transition hover:border-indigo-200 hover:bg-indigo-50/30"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-sm font-medium text-slate-800">
                                {sub.user_sentence}
                              </p>
                              <span
                                className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold ${scoreBadgeStyle(
                                  sub.score,
                                )}`}
                              >
                                {sub.score}/3
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
