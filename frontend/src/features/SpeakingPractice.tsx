import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSpeakingItem,
  deleteSpeakingItem,
  fetchSpeakingItemDetail,
  fetchSpeakingItems,
  submitSpeakingAudio,
} from '../api';
import type {
  PracticeAttempt,
  PracticeItem,
  PracticeItemDetail,
  SpeakingContent,
  SpeakingFeedback,
  SpeakingPart,
} from '../types';

interface PartMeta {
  id: SpeakingPart;
  label: string;
  title: string;
  defaultPrep: number;
  defaultSpeak: number;
  maxScore: number;
}

const SPEAKING_PARTS: PartMeta[] = [
  { id: 's_read_aloud', label: 'Q1–2 · Read Aloud', title: 'Đọc đoạn văn thành tiếng', defaultPrep: 45, defaultSpeak: 45, maxScore: 3 },
  { id: 's_describe_picture', label: 'Q3–4 · Picture', title: 'Miêu tả bức ảnh', defaultPrep: 45, defaultSpeak: 30, maxScore: 3 },
  { id: 's_respond_questions', label: 'Q5–7 · Questions', title: 'Trả lời câu hỏi nhanh', defaultPrep: 3, defaultSpeak: 15, maxScore: 3 },
  { id: 's_respond_info', label: 'Q8–10 · Info', title: 'Trả lời dựa vào thông tin cho sẵn', defaultPrep: 45, defaultSpeak: 15, maxScore: 3 },
  { id: 's_opinion', label: 'Q11 · Opinion', title: 'Trình bày quan điểm', defaultPrep: 45, defaultSpeak: 60, maxScore: 5 },
];

type RecordPhase = 'idle' | 'prep' | 'recording' | 'recorded';

function playBeep(freq = 880, duration = 0.18) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.value = 0.12;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  } catch {
    // Bỏ qua nếu trình duyệt chặn autoplay AudioContext
  }
}

function scoreStyle(score: number, maxScore: number) {
  const ratio = score / maxScore;
  if (ratio >= 0.8) return 'bg-emerald-100 text-emerald-800 border-emerald-300';
  if (ratio >= 0.6) return 'bg-amber-100 text-amber-800 border-amber-300';
  return 'bg-rose-100 text-rose-800 border-rose-300';
}

export default function SpeakingPractice({ apiKey }: { apiKey: string }) {
  const [part, setPart] = useState<SpeakingPart>('s_read_aloud');
  const [items, setItems] = useState<PracticeItem<SpeakingContent>[]>([]);
  const [active, setActive] = useState<PracticeItemDetail<SpeakingContent, SpeakingFeedback> | null>(null);
  const [mode, setMode] = useState<'practice' | 'create'>('practice');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form tạo đề
  const [title, setTitle] = useState('');
  const [textBody, setTextBody] = useState('');
  const [scenario, setScenario] = useState('');
  const [question, setQuestion] = useState('');
  const [speakSecInput, setSpeakSecInput] = useState(15);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Recorder & Timer state
  const [phase, setPhase] = useState<RecordPhase>('idle');
  const [countdown, setCountdown] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [latest, setLatest] = useState<PracticeAttempt<SpeakingFeedback> | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const partMeta = SPEAKING_PARTS.find((p) => p.id === part)!;

  const stopTracks = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const resetRecorder = useCallback(() => {
    stopTracks();
    setPhase('idle');
    setCountdown(0);
    setRecordedBlob(null);
    setRecordedUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
  }, [stopTracks]);

  const selectItem = useCallback(
    async (id: number) => {
      setErrorMsg(null);
      resetRecorder();
      setMode('practice');
      try {
        const detail = await fetchSpeakingItemDetail(id);
        setActive(detail);
        setLatest(detail.attempts[0] ?? null);
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải đề Speaking.');
      }
    },
    [resetRecorder]
  );

  const loadList = useCallback(
    async (targetPart: SpeakingPart, selectId?: number) => {
      try {
        const list = await fetchSpeakingItems(targetPart);
        setItems(list);
        const target = selectId ?? list[0]?.id;
        if (target) {
          await selectItem(target);
        } else {
          setActive(null);
          setLatest(null);
          setMode('create');
        }
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Không tải được danh sách đề.');
      }
    },
    [selectItem]
  );

  // Tải danh sách mỗi khi đổi part
  useEffect(() => {
    let isMounted = true;
    fetchSpeakingItems(part)
      .then(async (list) => {
        if (!isMounted) return;
        setItems(list);
        const firstId = list[0]?.id;
        if (firstId) {
          const detail = await fetchSpeakingItemDetail(firstId);
          if (!isMounted) return;
          setActive(detail);
          setLatest(detail.attempts[0] ?? null);
          setMode('practice');
        } else {
          setActive(null);
          setLatest(null);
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
  }, [part]);

  // Dọn dẹp micro khi unmount
  useEffect(() => {
    return () => {
      stopTracks();
    };
  }, [stopTracks]);

  // Hỗ trợ Ctrl+V dán ảnh khi đang ở màn hình tạo đề có ảnh
  useEffect(() => {
    if (mode !== 'create' || (part !== 's_describe_picture' && part !== 's_respond_info')) return;
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files || []).find((f) => f.type.startsWith('image/'));
      if (file) {
        setImageFile(file);
        setImagePreview((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(file);
        });
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [mode, part]);

  const startRecordingNow = useCallback(async () => {
    setErrorMsg(null);
    const speakDuration = active?.content_json.speak_seconds || partMeta.defaultSpeak;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : '';

      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setRecordedBlob(blob);
        setRecordedUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return URL.createObjectURL(blob);
        });
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setPhase('recorded');
      };

      mediaRecorderRef.current = recorder;
      playBeep(880, 0.16);
      recorder.start();
      setCountdown(speakDuration);
      setPhase('recording');
    } catch {
      setErrorMsg('Không thể truy cập Microphone. Hãy cấp quyền micro cho trình duyệt.');
      setPhase('idle');
    }
  }, [active, partMeta.defaultSpeak]);

  const stopRecordingNow = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      playBeep(520, 0.15);
      mediaRecorderRef.current.stop();
    }
  }, []);

  // Đếm ngược cho cả 2 pha: prep -> tự bật ghi âm, recording -> tự dừng
  useEffect(() => {
    if (phase !== 'prep' && phase !== 'recording') return;
    const id = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          if (phase === 'prep') {
            startRecordingNow();
          } else {
            stopRecordingNow();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, startRecordingNow, stopRecordingNow]);

  function handleStartSimulated() {
    resetRecorder();
    const prepDuration = active?.content_json.prep_seconds || partMeta.defaultPrep;
    setCountdown(prepDuration);
    setPhase('prep');
  }

  function handleSwitchPart(newPart: SpeakingPart) {
    resetRecorder();
    setErrorMsg(null);
    setPart(newPart);
    const meta = SPEAKING_PARTS.find((p) => p.id === newPart)!;
    setSpeakSecInput(meta.defaultSpeak);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const content: SpeakingContent = {
      prep_seconds: partMeta.defaultPrep,
      speak_seconds:
        part === 's_respond_questions' || part === 's_respond_info'
          ? speakSecInput
          : partMeta.defaultSpeak,
    };

    if (part === 's_read_aloud') content.text = textBody.trim();
    if (part === 's_describe_picture') content.notes = textBody.trim();
    if (part === 's_respond_questions') {
      content.scenario = scenario.trim();
      content.question = question.trim();
    }
    if (part === 's_respond_info') {
      content.info_text = textBody.trim();
      content.question = question.trim();
    }
    if (part === 's_opinion') content.topic_prompt = textBody.trim();

    if (part === 's_describe_picture' && !imageFile) {
      setErrorMsg('Dạng Miêu tả ảnh (Q3–4) cần chọn hoặc dán (Ctrl+V) 1 bức ảnh.');
      return;
    }

    setCreating(true);
    try {
      const created = await createSpeakingItem({
        part,
        title: title.trim(),
        content,
        image: imageFile,
      });
      setTitle('');
      setTextBody('');
      setScenario('');
      setQuestion('');
      setImageFile(null);
      setImagePreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      await loadList(part, created.id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tạo đề Speaking.');
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Xóa đề Speaking này và toàn bộ lịch sử ghi âm?')) return;
    try {
      await deleteSpeakingItem(id);
      await loadList(part);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi xóa đề.');
    }
  }

  async function handleSubmitAudio() {
    if (!active || !recordedBlob) return;
    if (!apiKey.trim()) {
      setErrorMsg('Vui lòng nhập Gemini API Key ở thanh trên cùng.');
      return;
    }
    setGrading(true);
    setErrorMsg(null);
    try {
      const attempt = await submitSpeakingAudio(active.id, recordedBlob, apiKey.trim());
      setLatest(attempt);
      setActive((prev) =>
        prev ? { ...prev, attempts: [attempt, ...prev.attempts] } : prev
      );
      resetRecorder();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi chấm điểm Speaking.');
    } finally {
      setGrading(false);
    }
  }

  return (
    <div>
      {/* Sub-navigation cho 5 dạng bài Speaking */}
      <div className="mb-5 flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1.5">
        {SPEAKING_PARTS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => handleSwitchPart(p.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              part === p.id
                ? 'bg-white text-indigo-700 shadow-2xs'
                : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Action Bar */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            resetRecorder();
            setMode('create');
            setErrorMsg(null);
          }}
          className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
            mode === 'create'
              ? 'bg-indigo-600 text-white'
              : 'border border-indigo-200 bg-white text-indigo-600 hover:bg-indigo-50'
          }`}
        >
          + Thêm đề {partMeta.label}
        </button>

        {items.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const pool = items.length > 1 && active ? items.filter((x) => x.id !== active.id) : items;
              selectItem(pool[Math.floor(Math.random() * pool.length)].id);
            }}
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
                type="button"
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

      {/* ==================== CREATE MODE ==================== */}
      {mode === 'create' && (
        <form
          onSubmit={handleCreate}
          className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs"
        >
          <h2 className="text-lg font-bold text-slate-800">
            Thêm đề {partMeta.label} — {partMeta.title}
          </h2>

          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên ngắn (VD: ETS Test 1 - Q1 Airport Announcement)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />

          {part === 's_read_aloud' && (
            <textarea
              required
              rows={6}
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder="Dán đoạn văn cần đọc thành tiếng..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          )}

          {(part === 's_describe_picture' || part === 's_respond_info') && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-600">
                  {part === 's_describe_picture'
                    ? 'Ảnh đề bài (bắt buộc — chọn file hoặc Ctrl+V)'
                    : 'Ảnh bảng lịch trình/thông báo (tùy chọn — hoặc nhập text bên dưới)'}
                </span>
                <label className="cursor-pointer rounded-md bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">
                  Chọn ảnh
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        setImageFile(f);
                        setImagePreview((prev) => {
                          if (prev) URL.revokeObjectURL(prev);
                          return URL.createObjectURL(f);
                        });
                      }
                    }}
                  />
                </label>
              </div>
              {imagePreview && (
                <img
                  src={imagePreview}
                  alt="Preview"
                  className="max-h-56 rounded-xl border border-slate-200 bg-slate-900 object-contain"
                />
              )}
            </div>
          )}

          {part === 's_describe_picture' && (
            <input
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder="Ghi chú từ vựng gợi ý (tùy chọn)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          )}

          {part === 's_respond_questions' && (
            <>
              <textarea
                rows={3}
                value={scenario}
                onChange={(e) => setScenario(e.target.value)}
                placeholder="Bối cảnh tình huống (VD: Imagine that a marketing firm is doing research in your country...)"
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <textarea
                required
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Câu hỏi cụ thể (Q5, Q6 hoặc Q7)..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </>
          )}

          {part === 's_respond_info' && (
            <>
              <textarea
                rows={5}
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                placeholder="Nội dung bảng lịch trình / thông tin (nếu không dùng ảnh)..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
              <textarea
                required
                rows={2}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Câu hỏi của người gọi (Q8, Q9 hoặc Q10)..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </>
          )}

          {(part === 's_respond_questions' || part === 's_respond_info') && (
            <div className="flex items-center gap-3 text-sm">
              <span className="font-medium text-slate-600">Thời gian trả lời:</span>
              {[15, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setSpeakSecInput(sec)}
                  className={`rounded-md border px-3 py-1 text-xs font-semibold ${
                    speakSecInput === sec
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {sec} giây ({sec === 15 ? 'Q5–6 / Q8–9' : 'Q7 / Q10'})
                </button>
              ))}
            </div>
          )}

          {part === 's_opinion' && (
            <textarea
              required
              rows={4}
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder="Dán câu hỏi trình bày quan điểm (Q11)..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
          )}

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
              {creating ? 'Đang lưu...' : 'Lưu đề Speaking'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== PRACTICE MODE ==================== */}
      {mode === 'practice' && active && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Cột trái: Nội dung đề + Bộ ghi âm */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    {partMeta.label}
                  </span>
                  <h3 className="text-base font-bold text-slate-800">{active.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(active.id)}
                  className="rounded-md px-2 py-1 text-xs text-rose-500 hover:bg-rose-50"
                >
                  Xóa
                </button>
              </div>

              {active.media_url && (
                <div className="mb-4 overflow-hidden rounded-xl bg-slate-900">
                  <img
                    src={active.media_url}
                    alt={active.title}
                    className="max-h-72 w-full object-contain"
                  />
                </div>
              )}

              {active.content_json.text && (
                <p className="whitespace-pre-line text-base leading-relaxed text-slate-800">
                  {active.content_json.text}
                </p>
              )}

              {active.content_json.scenario && (
                <p className="mb-2 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">
                  {active.content_json.scenario}
                </p>
              )}

              {active.content_json.info_text && (
                <div className="mb-3 whitespace-pre-line rounded-xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs leading-relaxed text-slate-800">
                  {active.content_json.info_text}
                </div>
              )}

              {active.content_json.question && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-sm font-semibold text-amber-950">
                  Question: {active.content_json.question}
                </div>
              )}

              {active.content_json.topic_prompt && (
                <p className="whitespace-pre-line text-base leading-relaxed text-slate-800">
                  {active.content_json.topic_prompt}
                </p>
              )}

              {active.content_json.notes && (
                <p className="mt-2 text-xs text-slate-500">Gợi ý: {active.content_json.notes}</p>
              )}
            </div>

            {/* Recording Control Panel */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>
                  Prep: {active.content_json.prep_seconds || partMeta.defaultPrep}s · Speak:{' '}
                  {active.content_json.speak_seconds || partMeta.defaultSpeak}s
                </span>
                {phase === 'prep' && (
                  <span className="font-mono text-sm font-bold text-amber-600">
                    ⏳ Chuẩn bị: {countdown}s
                  </span>
                )}
                {phase === 'recording' && (
                  <span className="animate-pulse font-mono text-sm font-bold text-rose-600">
                    ● Đang ghi âm: {countdown}s
                  </span>
                )}
              </div>

              {phase === 'idle' && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleStartSimulated}
                    className="flex-1 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-amber-600"
                  >
                    ⏱ Thi thật (Prep → Ghi âm)
                  </button>
                  <button
                    type="button"
                    onClick={startRecordingNow}
                    className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                  >
                    🎙 Ghi âm ngay
                  </button>
                </div>
              )}

              {phase === 'prep' && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={startRecordingNow}
                    className="flex-1 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-700"
                  >
                    Bỏ qua Prep & Nói ngay
                  </button>
                  <button
                    type="button"
                    onClick={resetRecorder}
                    className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600"
                  >
                    Hủy
                  </button>
                </div>
              )}

              {phase === 'recording' && (
                <button
                  type="button"
                  onClick={stopRecordingNow}
                  className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                >
                  ⏹ Dừng ghi âm
                </button>
              )}

              {phase === 'recorded' && recordedUrl && (
                <div className="space-y-3">
                  <audio controls src={recordedUrl} className="w-full" />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={resetRecorder}
                      disabled={grading}
                      className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Ghi âm lại
                    </button>
                    <button
                      type="button"
                      onClick={handleSubmitAudio}
                      disabled={grading}
                      className="flex-1 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      {grading ? 'AI đang nghe & chấm...' : `Nộp & Chấm điểm (0–${partMeta.maxScore})`}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Cột phải: Kết quả chấm + Lịch sử */}
          <div className="space-y-6 lg:col-span-7">
            {latest ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Kết quả chấm điểm Speaking
                  </span>
                  <span
                    className={`rounded-xl border px-3.5 py-1 text-lg font-extrabold ${scoreStyle(
                      latest.score,
                      latest.max_score
                    )}`}
                  >
                    {latest.score} / {latest.max_score}
                  </span>
                </div>

                {latest.audio_path && (
                  <div className="mb-4">
                    <audio controls src={latest.audio_path} className="w-full" />
                  </div>
                )}

                <div className="space-y-3.5 text-sm">
                  <div className="rounded-xl bg-slate-50 p-3.5">
                    <h4 className="mb-1 text-xs font-bold uppercase text-slate-500">
                      Transcript (AI nghe được)
                    </h4>
                    <p className="italic leading-relaxed text-slate-800">
                      “{latest.feedback_json.transcript}”
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold text-slate-700">Phát âm, Trọng âm & Ngữ điệu</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.pronunciation_intonation_feedback}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold text-slate-700">Ngữ pháp & Từ vựng</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.grammar_vocab_feedback}
                    </p>
                  </div>

                  <div>
                    <h4 className="font-semibold text-slate-700">Nội dung & Độ trôi chảy</h4>
                    <p className="mt-0.5 leading-relaxed text-slate-600">
                      {latest.feedback_json.content_delivery_feedback}
                    </p>
                  </div>

                  <div className="rounded-xl bg-indigo-50/70 p-4">
                    <h4 className="mb-1.5 font-semibold text-indigo-900">
                      {part === 's_read_aloud' ? 'Gợi ý ngắt nghỉ & nhấn âm' : 'Câu trả lời mẫu tham khảo'}
                    </h4>
                    <p className="whitespace-pre-line leading-relaxed text-indigo-950">
                      {latest.feedback_json.sample_answer}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white text-center text-sm text-slate-400">
                Bấm “Thi thật” hoặc “Ghi âm ngay” bên trái để bắt đầu luyện nói.
              </div>
            )}

            {active.attempts.length > 1 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h3 className="mb-3 text-sm font-bold text-slate-700">
                  Lịch sử các lần nói ({active.attempts.length})
                </h3>
                <div className="space-y-2">
                  {active.attempts.map((att) => (
                    <div
                      key={att.id}
                      onClick={() => setLatest(att)}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3 hover:border-indigo-200"
                    >
                      <p className="line-clamp-1 text-sm text-slate-700">
                        {att.user_text || '(Bản ghi âm)'}
                      </p>
                      <span
                        className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-bold ${scoreStyle(
                          att.score,
                          att.max_score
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