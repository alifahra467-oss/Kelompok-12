import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Clock,
  Copy,
  ListOrdered,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import { setAutoReloadBlocked } from '../lib/appVersion';
import {
  DEFAULT_NADIA_QUESTIONS,
  EXPLANATION_MODE_LABELS,
  type DeckTimerRule,
  type ExplanationDisplayMode,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from '../lib/nadiaQuizData';
import {
  fetchPublicQuizConfig,
  loadQuizDeck,
  resetQuizDeckToDefault,
  saveQuizDeck,
} from '../lib/quizStorage';

interface QuizBankEditorPanelProps {
  onDeckSaved?: (deck: NadiaQuizDeck) => void;
  externalDeckSyncTick?: number;
}

export const QuizBankEditorPanel: React.FC<QuizBankEditorPanelProps> = ({
  onDeckSaved,
  externalDeckSyncTick = 0,
}) => {
  const { adminToken, logoutAdmin } = useAdminAuth();

  const [deck, setDeck] = useState<NadiaQuizDeck | null>(null);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [serverUpdatePending, setServerUpdatePending] = useState(false);

  const [globalTimeInput, setGlobalTimeInput] = useState<string>('30');
  const [questionsCountInput, setQuestionsCountInput] = useState<string>('15');
  const [questionTimeInput, setQuestionTimeInput] = useState<string>('30');

  useEffect(() => {
    setAutoReloadBlocked(dirty);
    return () => setAutoReloadBlocked(false);
  }, [dirty]);

  const applyLoadedDeck = (loaded: NadiaQuizDeck, preserveSelection = false) => {
    setDeck(loaded);
    setGlobalTimeInput(String(loaded.defaultTimeSec));
    setQuestionsCountInput(String(loaded.questionsPerStudent));
    setSelectedId((curr) =>
      preserveSelection && loaded.questions.some((q) => q.id === curr)
        ? curr
        : loaded.questions[0]?.id ?? ''
    );
  };

  useEffect(() => {
    if (!adminToken) return;
    let active = true;
    void loadQuizDeck(adminToken)
      .then((loaded) => {
        if (!active) return;
        applyLoadedDeck(loaded, false);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
          logoutAdmin();
          return;
        }
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat bank soal.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [adminToken, logoutAdmin, externalDeckSyncTick]);

  // Pantau pembaruan bank soal dari server (misal pengaturan waktu dari tab Admin lain)
  useEffect(() => {
    if (!adminToken || !deck) return;
    let active = true;

    const checkServerDeck = async () => {
      if (saving) return;
      const fresh = await fetchPublicQuizConfig();
      if (!active || !fresh.deckUpdatedAtMs) return;
      if (fresh.deckUpdatedAtMs <= deck.updatedAtMs) return;

      if (!dirty) {
        try {
          const reloaded = await loadQuizDeck(adminToken);
          if (!active) return;
          applyLoadedDeck(reloaded, true);
          setServerUpdatePending(false);
          setNotice('Bank soal otomatis diperbarui ke versi terbaru dari server.');
          window.setTimeout(() => {
            if (active) setNotice(null);
          }, 3500);
        } catch {
          // Non-blocking
        }
      } else {
        setServerUpdatePending(true);
      }
    };

    const timer = window.setInterval(() => {
      void checkServerDeck();
    }, 6000);

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void checkServerDeck();
      }
    };
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [adminToken, deck, dirty, saving]);

  const selectedIndex = deck
    ? deck.questions.findIndex((q) => q.id === selectedId)
    : -1;
  const activeQuestion: NadiaQuizQuestion | null =
    deck && selectedIndex >= 0 ? deck.questions[selectedIndex] : null;

  useEffect(() => {
    if (activeQuestion) {
      setQuestionTimeInput(String(activeQuestion.timeLimitSec));
    }
  }, [activeQuestion?.id, activeQuestion?.timeLimitSec]);

  const showFeedback = (msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
    window.setTimeout(() => setNotice(null), 4000);
  };

  const updateDeck = (updater: (prev: NadiaQuizDeck) => NadiaQuizDeck) => {
    setDeck((prev) => {
      if (!prev) return prev;
      return updater(prev);
    });
    setDirty(true);
  };

  const updateQuestion = (
    questionId: string,
    patch: Partial<NadiaQuizQuestion>
  ) => {
    updateDeck((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === questionId ? { ...q, ...patch } : q
      ),
    }));
  };

  const handleSaveAll = async () => {
    if (!deck || !adminToken) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await saveQuizDeck(deck, adminToken);
      applyLoadedDeck(res.deck, true);
      setDirty(false);
      setServerUpdatePending(false);
      onDeckSaved?.(res.deck);
      const timerLabel =
        res.deck.timerRule === 'PER_QUESTION'
          ? 'sesuai waktu tiap soal'
          : res.deck.defaultTimeSec === 0
          ? 'tanpa batas waktu'
          : `${res.deck.defaultTimeSec} detik/soal`;
      showFeedback(
        `Tersimpan & langsung berlaku untuk mahasiswi: ${res.deck.questionsPerStudent} soal aktif (dari ${res.deck.questions.length} bank soal), waktu ${timerLabel}.`
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        logoutAdmin();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddQuestion = () => {
    if (!deck) return;
    const newId = `custom_q_${Date.now()}`;
    const newQuestion: NadiaQuizQuestion = {
      id: newId,
      topic: activeQuestion?.topic || 'Ulumul Qur’an II',
      questionText: '',
      options: ['', '', '', ''],
      correctIndex: 0,
      explanation: '',
      explanationMode: 'TOGGLE',
      points: 100,
      timeLimitSec: deck.defaultTimeSec ?? 30,
    };

    const insertAt = Math.min(deck.questionsPerStudent, deck.questions.length);
    const nextCount = Math.min(deck.questions.length + 1, deck.questionsPerStudent + 1);

    updateDeck((prev) => {
      const nextQuestions = [...prev.questions];
      nextQuestions.splice(insertAt, 0, newQuestion);
      return {
        ...prev,
        questionsPerStudent: nextCount,
        questions: nextQuestions,
      };
    });
    setQuestionsCountInput(String(nextCount));
    setSelectedId(newId);
    showFeedback(
      `Pertanyaan baru ditambahkan sebagai Soal #${insertAt + 1} (langsung masuk paket aktif mahasiswi). Isi soal & penjelasan lalu klik Simpan Perubahan.`
    );
  };

  const handleDuplicateQuestion = (q: NadiaQuizQuestion) => {
    if (!deck) return;
    const dupId = `dup_q_${Date.now()}`;
    const clone: NadiaQuizQuestion = {
      ...q,
      id: dupId,
      options: [...q.options],
    };
    const idx = deck.questions.findIndex((item) => item.id === q.id);
    const insertedInActive = idx < deck.questionsPerStudent;
    const nextCount = insertedInActive
      ? Math.min(deck.questions.length + 1, deck.questionsPerStudent + 1)
      : deck.questionsPerStudent;

    updateDeck((prev) => {
      const pos = prev.questions.findIndex((item) => item.id === q.id);
      const next = [...prev.questions];
      next.splice(pos + 1, 0, clone);
      return {
        ...prev,
        questionsPerStudent: nextCount,
        questions: next,
      };
    });
    setQuestionsCountInput(String(nextCount));
    setSelectedId(dupId);
  };

  const handleDeleteQuestion = (questionId: string) => {
    if (!deck || deck.questions.length <= 1) {
      showFeedback('Minimal harus ada 1 pertanyaan.');
      return;
    }
    const idx = deck.questions.findIndex((q) => q.id === questionId);
    const remaining = deck.questions.filter((q) => q.id !== questionId);
    const fallbackNext = remaining[Math.min(idx, remaining.length - 1)]?.id ?? '';
    const nextCount = Math.max(1, Math.min(deck.questionsPerStudent, remaining.length));

    updateDeck((prev) => ({
      ...prev,
      questionsPerStudent: Math.max(1, Math.min(prev.questionsPerStudent, remaining.length)),
      questions: remaining,
    }));
    setQuestionsCountInput(String(nextCount));
    if (selectedId === questionId) {
      setSelectedId(fallbackNext);
    }
  };

  const handleMoveQuestion = (questionId: string, dir: -1 | 1) => {
    updateDeck((prev) => {
      const idx = prev.questions.findIndex((q) => q.id === questionId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.questions.length) return prev;
      const next = [...prev.questions];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, questions: next };
    });
  };

  const handleActivateReserveQuestion = (questionId: string) => {
    if (!deck) return;
    const idx = deck.questions.findIndex((q) => q.id === questionId);
    if (idx < 0) return;
    const nextCount = Math.min(deck.questions.length, idx + 1);
    updateDeck((prev) => ({
      ...prev,
      questionsPerStudent: nextCount,
    }));
    setQuestionsCountInput(String(nextCount));
    showFeedback(
      `Jumlah soal aktif dinaikkan ke ${nextCount} agar Soal #${idx + 1} tampil untuk mahasiswi. Klik Simpan Perubahan untuk menerapkan.`
    );
  };

  const handleConfirmReset = async () => {
    if (!adminToken) return;
    setConfirmResetOpen(false);
    setSaving(true);
    setErrorMsg(null);
    try {
      const restored = await resetQuizDeckToDefault(adminToken);
      applyLoadedDeck(restored, false);
      setDirty(false);
      onDeckSaved?.(restored);
      showFeedback(`${restored.questions.length} soal materi awal berhasil dikembalikan.`);
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        logoutAdmin();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Gagal mereset soal.');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !deck) {
    return (
      <div
        className="rounded-[20px] border border-[#7cc4ff]/22 p-10 text-center text-sm text-[#9ad2ff]"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.7)' }}
      >
        Memuat editor soal &amp; pengaturan...
      </div>
    );
  }

  const activeCount = Math.min(deck.questionsPerStudent, deck.questions.length);

  return (
    <div className="space-y-6">
      {serverUpdatePending && (
        <div className="rounded-xl border border-[#f3cf73]/55 bg-[#e5b94c]/15 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm text-[#f3cf73]">
          <span className="font-semibold">
            Ada pembaruan terbaru pada pengaturan atau bank soal di server.
          </span>
          <button
            type="button"
            onClick={() => {
              if (!adminToken) return;
              void loadQuizDeck(adminToken).then((reloaded) => {
                applyLoadedDeck(reloaded, true);
                setDirty(false);
                setServerUpdatePending(false);
                showFeedback('Versi terbaru dari server berhasil dimuat.');
              });
            }}
            className="px-3.5 py-1.5 rounded-lg bg-[#e5b94c] text-[#041524] text-xs font-extrabold hover:brightness-105"
          >
            Muat Versi Terbaru
          </button>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/18 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-200 text-left">
          {notice}
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-rose-400/50 bg-rose-500/18 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-200 text-left">
          {errorMsg}
        </div>
      )}

      {/* Ringkasan & Kontrol Cepat Waktu + Jumlah Soal + Simpan Langsung */}
      <section
        className="rounded-[20px] border border-[#7cc4ff]/22 p-5 sm:p-6 space-y-5 backdrop-blur-[12px] text-left"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.74)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#f3cf73]">
              Kendali Soal, Waktu &amp; Penjelasan (Langsung Terapkan ke Mahasiswi)
            </h2>
            <p className="text-xs text-[#9ad2ff] mt-0.5">
              Setiap perubahan waktu, jumlah soal, pertanyaan baru, atau penjelasan yang Anda simpan akan langsung tampil di layar mahasiswi.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/80 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Soal Awal</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm text-[#041524] inline-flex items-center gap-1.5 hover:brightness-105 transition-all disabled:opacity-60 whitespace-nowrap shrink-0"
              style={{
                background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
              }}
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : dirty
                  ? 'Simpan & Terapkan ke Mahasiswi*'
                  : 'Simpan Semua'}
              </span>
            </button>
          </div>
        </div>

        {/* Baris 1: Judul, Subjudul, Jumlah Soal, Waktu */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-semibold text-[#9ad2ff]">
              Judul Kuis
            </label>
            <input
              type="text"
              value={deck.title}
              onChange={(e) =>
                updateDeck((prev) => ({ ...prev, title: e.target.value }))
              }
              className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-xs font-semibold text-[#9ad2ff]">
              Subjudul / Kelompok
            </label>
            <input
              type="text"
              value={deck.subtitle}
              onChange={(e) =>
                updateDeck((prev) => ({ ...prev, subtitle: e.target.value }))
              }
              className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="flex items-center gap-1 text-xs font-semibold text-[#9ad2ff]">
              <ListOrdered className="w-3.5 h-3.5 text-[#f3cf73]" />
              <span>Jumlah Soal Mahasiswi</span>
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, deck.questions.length)}
              value={questionsCountInput}
              onChange={(e) => {
                const raw = e.target.value;
                setQuestionsCountInput(raw);
                const parsed = Number(raw);
                if (raw !== '' && Number.isFinite(parsed) && parsed >= 1) {
                  const clamped = Math.min(deck.questions.length, Math.round(parsed));
                  updateDeck((prev) => ({ ...prev, questionsPerStudent: clamped }));
                }
              }}
              onBlur={() => {
                const parsed = Number(questionsCountInput);
                const clamped =
                  Number.isFinite(parsed) && parsed >= 1
                    ? Math.min(deck.questions.length, Math.round(parsed))
                    : deck.questionsPerStudent;
                setQuestionsCountInput(String(clamped));
                if (clamped !== deck.questionsPerStudent) {
                  updateDeck((prev) => ({ ...prev, questionsPerStudent: clamped }));
                }
              }}
              className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="flex items-center gap-1 text-xs font-semibold text-[#9ad2ff]">
              <Clock className="w-3.5 h-3.5 text-[#f3cf73]" />
              <span>Aturan Waktu Mahasiswi</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                value={deck.timerRule}
                onChange={(e) => {
                  const nextRule: DeckTimerRule =
                    e.target.value === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL';
                  updateDeck((prev) => ({ ...prev, timerRule: nextRule }));
                }}
                className="flex-1 min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/90 px-3 py-2 text-xs sm:text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
              >
                <option value="GLOBAL">Seragam Semua Soal</option>
                <option value="PER_QUESTION">Sesuai Waktu Tiap Soal</option>
              </select>

              {deck.timerRule === 'GLOBAL' && (
                <div className="flex items-center gap-1 rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-2.5 min-h-[42px] w-24 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={globalTimeInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setGlobalTimeInput(raw);
                      const parsed = Number(raw);
                      if (raw !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600) {
                        updateDeck((prev) => ({
                          ...prev,
                          defaultTimeSec: Math.round(parsed),
                        }));
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(globalTimeInput);
                      const clamped =
                        Number.isFinite(parsed) && parsed >= 0 && parsed <= 600
                          ? Math.round(parsed)
                          : deck.defaultTimeSec;
                      setGlobalTimeInput(String(clamped));
                      if (clamped !== deck.defaultTimeSec) {
                        updateDeck((prev) => ({ ...prev, defaultTimeSec: clamped }));
                      }
                    }}
                    aria-label="Durasi detik seragam"
                    className="w-full bg-transparent text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none"
                  />
                  <span className="text-[11px] font-semibold text-[#9ad2ff]">dtk</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Workspace 2 Kolom: Daftar Soal & Editor Pertanyaan Aktif */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside
          className="lg:col-span-4 rounded-[20px] border border-[#7cc4ff]/22 p-4 space-y-3 backdrop-blur-[12px]"
          style={{ backgroundColor: 'rgba(11, 45, 74, 0.7)' }}
        >
          <div className="flex items-center justify-between gap-2 pb-1">
            <div>
              <div className="text-sm font-bold text-[#f3cf73]">
                Daftar Soal ({deck.questions.length})
              </div>
              <div className="text-[11px] text-[#9ad2ff]">
                No. 1–{activeCount} tampil ke mahasiswi
              </div>
            </div>
            <button
              type="button"
              onClick={handleAddQuestion}
              className="min-h-[38px] px-3 py-1.5 rounded-xl font-bold text-xs text-[#041524] inline-flex items-center gap-1 hover:brightness-105 whitespace-nowrap shrink-0"
              style={{
                background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Soal</span>
            </button>
          </div>

          <div className="space-y-2 max-h-[62vh] overflow-y-auto pr-1">
            {deck.questions.map((q, idx) => {
              const isSelected = q.id === selectedId;
              const isActiveInQuiz = idx < activeCount;
              const modeShort = EXPLANATION_MODE_LABELS[q.explanationMode].shortLabel;
              const hasExp = q.explanation.trim().length > 0;
              const effectiveSec =
                deck.timerRule === 'PER_QUESTION' ? q.timeLimitSec : deck.defaultTimeSec;

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedId(q.id)}
                  className={`w-full p-3 rounded-xl border text-left transition-colors space-y-1 ${
                    isSelected
                      ? 'bg-[#38a3f8]/20 border-[#f3cf73]/75 text-white'
                      : 'bg-white/[0.04] border-white/10 text-white/80 hover:bg-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-[#f3cf73] tabular-nums truncate">
                      SOAL #{idx + 1} · {q.topic || 'Umum'}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold shrink-0 ${
                        isActiveInQuiz
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                          : 'bg-white/10 text-white/55 border border-white/15'
                      }`}
                    >
                      {isActiveInQuiz ? 'Tampil' : 'Cadangan'}
                    </span>
                  </div>
                  <div className="text-[13px] font-medium line-clamp-2 leading-snug text-white">
                    {q.questionText.trim() || '(Pertanyaan baru — klik untuk mengisi)'}
                  </div>
                  <div className="text-[11px] text-white/55 flex flex-wrap items-center gap-x-2">
                    <span>Kunci: {String.fromCharCode(65 + q.correctIndex)}</span>
                    <span>·</span>
                    <span>{effectiveSec === 0 ? 'Tanpa batas' : `${effectiveSec} dtk`}</span>
                    <span>·</span>
                    <span>{hasExp ? `Penjelasan (${modeShort})` : 'Belum ada penjelasan'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        <section
          className="lg:col-span-8 rounded-[20px] border border-[#7cc4ff]/22 p-5 sm:p-7 backdrop-blur-[12px] text-left"
          style={{ backgroundColor: 'rgba(11, 45, 74, 0.74)' }}
        >
          {!activeQuestion ? (
            <p className="text-sm text-[#9ad2ff]">
              Pilih pertanyaan di daftar sebelah kiri atau tambah pertanyaan baru.
            </p>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#f3cf73]">
                      Mengedit Pertanyaan #{selectedIndex + 1}
                    </span>
                    {selectedIndex >= activeCount && (
                      <button
                        type="button"
                        onClick={() => handleActivateReserveQuestion(activeQuestion.id)}
                        className="px-2.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-[11px] font-bold text-amber-200 hover:bg-amber-500/30"
                      >
                        Cadangan · Klik agar Tampil ke Mahasiswi
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-[#9ad2ff] mt-0.5">
                    Ubah teks soal, pilihan jawaban, kunci, durasi, dan penjelasan di bawah ini.
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={selectedIndex <= 0}
                    onClick={() => handleMoveQuestion(activeQuestion.id, -1)}
                    className="p-2 rounded-lg border border-white/15 text-white/80 hover:bg-white/10 disabled:opacity-30"
                    title="Geser ke atas"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={selectedIndex >= deck.questions.length - 1}
                    onClick={() => handleMoveQuestion(activeQuestion.id, 1)}
                    className="p-2 rounded-lg border border-white/15 text-white/80 hover:bg-white/10 disabled:opacity-30"
                    title="Geser ke bawah"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicateQuestion(activeQuestion)}
                    className="p-2 rounded-lg border border-white/15 text-[#9ad2ff] hover:bg-white/10"
                    title="Duplikat soal"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteQuestion(activeQuestion.id)}
                    className="p-2 rounded-lg border border-rose-400/35 text-rose-300 hover:bg-rose-500/20"
                    title="Hapus soal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-6 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#9ad2ff]">
                    Materi / Sub-Bab
                  </label>
                  <input
                    type="text"
                    value={activeQuestion.topic}
                    onChange={(e) =>
                      updateQuestion(activeQuestion.id, { topic: e.target.value })
                    }
                    placeholder="Contoh: Asbabun Nuzul"
                    className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#9ad2ff]">
                    Waktu Khusus Soal Ini (Detik)
                  </label>
                  <div className="flex items-center gap-2">
                    <select
                      value={
                        [0, 15, 30, 45, 60, 90, 120].includes(activeQuestion.timeLimitSec)
                          ? String(activeQuestion.timeLimitSec)
                          : 'custom'
                      }
                      onChange={(e) => {
                        if (e.target.value === 'custom') {
                          if ([0, 15, 30, 45, 60, 90, 120].includes(activeQuestion.timeLimitSec)) {
                            updateQuestion(activeQuestion.id, { timeLimitSec: 25 });
                            setQuestionTimeInput('25');
                          }
                          return;
                        }
                        const sec = Number(e.target.value);
                        setQuestionTimeInput(String(sec));
                        updateQuestion(activeQuestion.id, { timeLimitSec: sec });
                      }}
                      className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/90 px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                    >
                      <option value="0">Tanpa Batas</option>
                      <option value="15">15 Detik</option>
                      <option value="30">30 Detik</option>
                      <option value="45">45 Detik</option>
                      <option value="60">60 Detik</option>
                      <option value="90">90 Detik</option>
                      <option value="120">120 Detik</option>
                      <option value="custom">Kustom (dtk)</option>
                    </select>
                    {![0, 15, 30, 45, 60, 90, 120].includes(activeQuestion.timeLimitSec) && (
                      <input
                        type="number"
                        min={1}
                        max={600}
                        value={questionTimeInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setQuestionTimeInput(raw);
                          const parsed = Number(raw);
                          if (raw !== '' && Number.isFinite(parsed) && parsed >= 1 && parsed <= 600) {
                            updateQuestion(activeQuestion.id, {
                              timeLimitSec: Math.round(parsed),
                            });
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number(questionTimeInput);
                          const clamped =
                            Number.isFinite(parsed) && parsed >= 1 && parsed <= 600
                              ? Math.round(parsed)
                              : activeQuestion.timeLimitSec;
                          setQuestionTimeInput(String(clamped));
                          if (clamped !== activeQuestion.timeLimitSec) {
                            updateQuestion(activeQuestion.id, { timeLimitSec: clamped });
                          }
                        }}
                        aria-label="Waktu kustom dalam detik"
                        className="w-20 min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-2.5 py-2 text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#38a3f8] shrink-0"
                      />
                    )}
                  </div>
                  {deck.timerRule === 'GLOBAL' && (
                    <div className="text-[11px] text-amber-200/90 leading-snug">
                      Mode saat ini: Seragam {deck.defaultTimeSec === 0 ? 'Tanpa Batas' : `${deck.defaultTimeSec} dtk`}.{' '}
                      <button
                        type="button"
                        onClick={() => updateDeck((prev) => ({ ...prev, timerRule: 'PER_QUESTION' }))}
                        className="underline font-bold text-[#f3cf73] hover:text-white"
                      >
                        Pakai waktu per soal
                      </button>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-3 space-y-1.5">
                  <label className="block text-xs font-semibold text-[#9ad2ff]">
                    Poin Benar
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={1000}
                    step={10}
                    value={activeQuestion.points}
                    onChange={(e) => {
                      const parsed = Number(e.target.value);
                      if (Number.isFinite(parsed) && parsed >= 10) {
                        updateQuestion(activeQuestion.id, {
                          points: Math.min(1000, Math.round(parsed)),
                        });
                      }
                    }}
                    className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-[#9ad2ff]">
                  Teks Pertanyaan
                </label>
                <textarea
                  rows={4}
                  value={activeQuestion.questionText}
                  onChange={(e) =>
                    updateQuestion(activeQuestion.id, { questionText: e.target.value })
                  }
                  placeholder="Ketik pertanyaan di sini..."
                  className="w-full rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-4 py-3 text-[16px] font-semibold text-white leading-relaxed placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                />
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-[#9ad2ff]">
                    Pilihan Jawaban (Pilih satu sebagai Kunci Benar)
                  </label>
                  {activeQuestion.options.length < 6 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateQuestion(activeQuestion.id, {
                          options: [...activeQuestion.options, ''],
                        })
                      }
                      className="text-xs font-bold text-[#f3cf73] hover:underline inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah Pilihan</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {activeQuestion.options.map((opt, optIdx) => {
                    const isKey = activeQuestion.correctIndex === optIdx;
                    return (
                      <div
                        key={optIdx}
                        className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-start gap-2.5 ${
                          isKey
                            ? 'border-emerald-400/55 bg-emerald-500/12'
                            : 'border-white/12 bg-[#041524]/50'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateQuestion(activeQuestion.id, {
                              correctIndex: optIdx,
                            })
                          }
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg border text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors ${
                            isKey
                              ? 'bg-emerald-400 border-emerald-300 text-[#041524]'
                              : 'bg-white/[0.06] border-white/20 text-[#9ad2ff] hover:bg-white/[0.12]'
                          }`}
                        >
                          <span className="font-extrabold">
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          {isKey && <Check className="w-3.5 h-3.5" />}
                          <span>{isKey ? 'Kunci Benar' : 'Jadikan Kunci'}</span>
                        </button>

                        <textarea
                          rows={2}
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = activeQuestion.options.map((o, i) =>
                              i === optIdx ? e.target.value : o
                            );
                            updateQuestion(activeQuestion.id, { options: nextOpts });
                          }}
                          placeholder={`Isi pilihan ${String.fromCharCode(65 + optIdx)}...`}
                          className="flex-1 rounded-lg border border-white/15 bg-[#041524]/60 px-3 py-2 text-[14.5px] text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                        />

                        {activeQuestion.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              const filtered = activeQuestion.options.filter(
                                (_, i) => i !== optIdx
                              );
                              let nextCorrect = activeQuestion.correctIndex;
                              if (optIdx === activeQuestion.correctIndex) {
                                nextCorrect = 0;
                              } else if (optIdx < activeQuestion.correctIndex) {
                                nextCorrect -= 1;
                              }
                              updateQuestion(activeQuestion.id, {
                                options: filtered,
                                correctIndex: Math.min(nextCorrect, filtered.length - 1),
                              });
                            }}
                            className="p-2 rounded-lg text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/15 self-end sm:self-start"
                            title="Hapus pilihan ini"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[#e5b94c]/35 bg-[#041524]/65 p-4 sm:p-5 space-y-4">
                <div className="text-xs font-bold uppercase tracking-wider text-[#f3cf73]">
                  Pengaturan Penjelasan Pertanyaan Ini
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(['TOGGLE', 'AUTO_AFTER_ANSWER', 'HIDDEN'] as ExplanationDisplayMode[]).map(
                    (modeKey) => {
                      const active = activeQuestion.explanationMode === modeKey;
                      const info = EXPLANATION_MODE_LABELS[modeKey];
                      return (
                        <button
                          key={modeKey}
                          type="button"
                          onClick={() =>
                            updateQuestion(activeQuestion.id, {
                              explanationMode: modeKey,
                            })
                          }
                          className={`p-3 rounded-xl border text-left transition-colors ${
                            active
                              ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                              : 'bg-white/[0.04] border-white/12 text-white/75 hover:bg-white/[0.08]'
                          }`}
                        >
                          <div className="text-[12.5px] font-bold flex items-center justify-between gap-1">
                            <span>{info.label}</span>
                            {active && <Check className="w-3.5 h-3.5 text-[#f3cf73] shrink-0" />}
                          </div>
                          <p className="text-[11.5px] text-white/65 mt-1 leading-snug">
                            {info.description}
                          </p>
                        </button>
                      );
                    }
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-[#9ad2ff]">
                    Isi Penjelasan (Opsional — Langsung Muncul di Tampilan Mahasiswi)
                  </label>
                  <textarea
                    rows={4}
                    value={activeQuestion.explanation}
                    onChange={(e) =>
                      updateQuestion(activeQuestion.id, {
                        explanation: e.target.value,
                      })
                    }
                    placeholder="Tulis penjelasan atau dalil pendukung yang akan tampil saat tombol 'Lihat Penjelasan' dibuka..."
                    className="w-full rounded-xl border border-[#7cc4ff]/25 bg-[#0b2d4a]/70 px-3.5 py-2.5 text-sm text-white placeholder:text-white/40 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleAddQuestion}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#7cc4ff]/35 text-[#9ad2ff] hover:text-white hover:bg-white/[0.06] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Pertanyaan Baru</span>
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveAll()}
                  className="min-h-[42px] px-5 py-2 rounded-xl font-bold text-xs sm:text-sm text-[#041524] inline-flex items-center gap-1.5 hover:brightness-105 disabled:opacity-60"
                  style={{
                    background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                  }}
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saving ? 'Menyimpan...' : 'Simpan & Terapkan ke Mahasiswi'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="max-w-md w-full rounded-[20px] border border-[#e5b94c]/40 p-6 space-y-4 text-left shadow-2xl"
            style={{ backgroundColor: '#07223a' }}
          >
            <h3 className="text-lg font-bold text-white">Kembalikan Soal Awal?</h3>
            <p className="text-sm text-[#9ad2ff] leading-relaxed">
              Tindakan ini akan mengganti seluruh pertanyaan yang ada dengan {DEFAULT_NADIA_QUESTIONS.length} soal awal materi Ulumul Qur’an II. Pertanyaan tambahan yang Anda buat akan terhapus.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReset()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-600"
              >
                Ya, Kembalikan Soal Awal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
