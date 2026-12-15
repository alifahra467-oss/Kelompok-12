import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Clock,
  ListOrdered,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  deckToAppData,
  getAppData,
  getCurrentSettings,
  setAppData,
} from '../lib/appDataStore';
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
  resetStoredQuizQuestions,
  saveQuizDeck,
  saveStoredQuizQuestions,
  subscribeCloudQuizConfig,
} from '../lib/quizStorage';
import { ExportAppDataCard } from './ExportAppDataCard';
import { FloatingToast } from './FloatingToast';

interface QuizBankEditorPanelProps {
  onDeckSaved?: (deck: NadiaQuizDeck) => void;
  externalDeckSyncTick?: number;
  showExportCard?: boolean;
}

interface QuestionFormState {
  topic: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctIndex: number; // 0 = A, 1 = B, 2 = C, 3 = D
  explanation: string;
  explanationMode: ExplanationDisplayMode;
  timeLimitSec: number;
  points: number;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function createEmptyFormState(
  defaultTimeSec = getCurrentSettings().timePerQuestion
): QuestionFormState {
  return {
    topic: 'Ulumul Qur’an II',
    questionText: '',
    optionA: '',
    optionB: '',
    optionC: '',
    optionD: '',
    correctIndex: 0,
    explanation: '',
    explanationMode: 'TOGGLE',
    timeLimitSec: Number(defaultTimeSec),
    points: 100,
  };
}

export const QuizBankEditorPanel: React.FC<QuizBankEditorPanelProps> = ({
  onDeckSaved,
  externalDeckSyncTick = 0,
  showExportCard = true,
}) => {
  const { adminToken, getFreshAdminToken, logoutAdmin } = useAdminAuth();
  const formSectionRef = useRef<HTMLFormElement | null>(null);

  const [deck, setDeck] = useState<NadiaQuizDeck | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [pendingDeleteIndex, setPendingDeleteIndex] = useState<number | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // State Form Tambah & Edit Soal (Indeks null = Tambah Baru, angka >= 0 = Edit Soal pada indeks tsb)
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [formState, setFormState] = useState<QuestionFormState>(() => {
    const initial = getCurrentSettings();
    return createEmptyFormState(initial.timePerQuestion);
  });
  const [formTimeInput, setFormTimeInput] = useState<string>(() =>
    String(getCurrentSettings().timePerQuestion)
  );

  // Pengaturan Header Bank Soal (otomatis terisi dari quiz_admin_settings_permanent / APP_DATA)
  const [headerDirty, setHeaderDirty] = useState(false);
  const [globalTimeInput, setGlobalTimeInput] = useState<string>(() =>
    String(getCurrentSettings().timePerQuestion)
  );
  const [questionsCountInput, setQuestionsCountInput] = useState<string>(() =>
    String(getCurrentSettings().totalQuestions)
  );

  const isFormDirty =
    editingIndex !== null ||
    formState.questionText.trim().length > 0 ||
    formState.optionA.trim().length > 0 ||
    formState.optionB.trim().length > 0 ||
    formState.optionC.trim().length > 0 ||
    formState.optionD.trim().length > 0 ||
    formState.explanation.trim().length > 0;

  useEffect(() => {
    setAutoReloadBlocked(headerDirty || isFormDirty);
    return () => setAutoReloadBlocked(false);
  }, [headerDirty, isFormDirty]);

  const syncLocalControls = (loaded: NadiaQuizDeck) => {
    setDeck(loaded);
    setGlobalTimeInput(String(loaded.defaultTimeSec));
    setQuestionsCountInput(String(loaded.questionsPerStudent));
    saveStoredQuizQuestions(loaded.questions);
  };

  useEffect(() => {
    if (!adminToken) return;
    let active = true;
    void loadQuizDeck(adminToken)
      .then((loaded) => {
        if (!active) return;
        syncLocalControls(loaded);
        if (editingIndex === null) {
          setFormState(createEmptyFormState(loaded.defaultTimeSec));
          setFormTimeInput(String(loaded.defaultTimeSec));
        }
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

  // Sinkronisasi otomatis apabila pengaturan berubah dari tab/perangkat Admin lain (real-time Firestore + fallback)
  useEffect(() => {
    if (!adminToken || !deck) return;
    let active = true;

    const unsubscribeCloud = subscribeCloudQuizConfig(({ deck: cloudDeck, updatedAtMs }) => {
      if (!active || saving || headerDirty) return;
      if (updatedAtMs <= deck.updatedAtMs) return;
      syncLocalControls(cloudDeck);
    });

    const checkServerDeck = async () => {
      if (saving || headerDirty) return;
      const fresh = await fetchPublicQuizConfig();
      if (!active || !fresh.deckUpdatedAtMs) return;
      if (fresh.deckUpdatedAtMs <= deck.updatedAtMs) return;

      try {
        const reloaded = await loadQuizDeck(adminToken);
        if (!active) return;
        syncLocalControls(reloaded);
      } catch {
        // Non-blocking
      }
    };

    const timer = window.setInterval(() => {
      void checkServerDeck();
    }, 8000);

    return () => {
      active = false;
      unsubscribeCloud();
      window.clearInterval(timer);
    };
  }, [adminToken, deck, saving, headerDirty]);

  const toastTimerRef = useRef<number | null>(null);

  const showFeedback = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setNotice(msg);
    setErrorMsg(null);
    toastTimerRef.current = window.setTimeout(() => setNotice(null), 4500);
  };

  const showError = (msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setErrorMsg(msg);
    setNotice(null);
    toastTimerRef.current = window.setTimeout(() => setErrorMsg(null), 5500);
  };

  const resetFormToCreateMode = (defaultSec: number) => {
    setEditingIndex(null);
    setFormState(createEmptyFormState(defaultSec));
    setFormTimeInput(String(defaultSec));
  };

  const persistDeckChanges = async (
    nextDeck: NadiaQuizDeck,
    successMessage: string
  ): Promise<boolean> => {
    const token = (await getFreshAdminToken()) ?? adminToken;
    if (!token) {
      showError('Sesi Google Admin tidak ditemukan. Silakan masuk ulang.');
      return false;
    }

    setSaving(true);
    setErrorMsg(null);
    // Langsung perbarui state lokal & window.APP_DATA & quiz_admin_settings_permanent agar UI langsung merespons
    setDeck(nextDeck);
    setAppData(deckToAppData(nextDeck, true), { locallyModified: true, persistPermanent: true });
    saveStoredQuizQuestions(nextDeck.questions);

    try {
      const res = await saveQuizDeck(nextDeck, token);
      syncLocalControls(res.deck);
      setHeaderDirty(false);
      onDeckSaved?.(res.deck);
      showFeedback(`Pengaturan berhasil disinkronkan ke semua peserta! ${successMessage}`);
      return true;
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        const refreshed = await getFreshAdminToken(true);
        if (refreshed && refreshed !== token) {
          try {
            const retried = await saveQuizDeck(nextDeck, refreshed);
            syncLocalControls(retried.deck);
            setHeaderDirty(false);
            onDeckSaved?.(retried.deck);
            showFeedback(`Pengaturan berhasil disinkronkan ke semua peserta! ${successMessage}`);
            return true;
          } catch (retryErr) {
            if (retryErr instanceof Error && retryErr.message === 'ADMIN_UNAUTHORIZED') {
              logoutAdmin();
              return false;
            }
          }
        } else {
          logoutAdmin();
          return false;
        }
      }
      onDeckSaved?.(nextDeck);
      showError(
        err instanceof Error
          ? err.message
          : 'Tersimpan di browser ini, tetapi gagal menyinkronkan ke server.'
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHeaderSettings = async () => {
    if (!deck) return;

    const parsedCount = Number(questionsCountInput);
    const clampedCount =
      questionsCountInput.trim() !== '' && Number.isFinite(parsedCount) && parsedCount >= 1
        ? Math.max(1, Math.min(deck.questions.length, Math.round(parsedCount)))
        : Math.max(1, Math.min(deck.questions.length, deck.questionsPerStudent));

    const parsedGlobalSec = Number(globalTimeInput);
    const clampedGlobalSec =
      globalTimeInput.trim() !== '' &&
      Number.isFinite(parsedGlobalSec) &&
      parsedGlobalSec >= 0 &&
      parsedGlobalSec <= 600
        ? Math.round(parsedGlobalSec)
        : deck.defaultTimeSec;

    setQuestionsCountInput(String(clampedCount));
    setGlobalTimeInput(String(clampedGlobalSec));

    const nextDeck: NadiaQuizDeck = {
      ...deck,
      defaultTimeSec: clampedGlobalSec,
      questionsPerStudent: clampedCount,
    };
    const timerLabel =
      nextDeck.timerRule === 'PER_QUESTION'
        ? 'sesuai waktu tiap soal'
        : nextDeck.defaultTimeSec === 0
        ? 'tanpa batas waktu'
        : `${nextDeck.defaultTimeSec} detik/soal`;

    await persistDeckChanges(
      nextDeck,
      `Pengaturan diterapkan: ${clampedCount} soal aktif (maks ${nextDeck.questions.length} soal), waktu ${timerLabel}.`
    );
  };

  const handleSubmitQuestionForm = async () => {
    if (!deck) return;

    const cleanQuestion = formState.questionText.trim();
    const cleanA = formState.optionA.trim();
    const cleanB = formState.optionB.trim();
    const cleanC = formState.optionC.trim();
    const cleanD = formState.optionD.trim();

    if (!cleanQuestion) {
      showError('Isi teks pertanyaan terlebih dahulu sebelum menyimpan soal.');
      return;
    }
    if (!cleanA || !cleanB || !cleanC || !cleanD) {
      showError('Lengkapi keempat pilihan jawaban (A, B, C, dan D).');
      return;
    }

    const parsedTimeSec = Number(formTimeInput);
    const safeTimeSec =
      formTimeInput.trim() !== '' &&
      Number.isFinite(parsedTimeSec) &&
      parsedTimeSec >= 0 &&
      parsedTimeSec <= 600
        ? Math.round(parsedTimeSec)
        : Math.max(0, Math.min(600, Math.round(formState.timeLimitSec) || 0));

    const safeCorrectIndex = Math.max(0, Math.min(3, formState.correctIndex));
    const safePoints = Math.max(10, Math.min(1000, Math.round(formState.points) || 100));

    const existingQuestion =
      editingIndex !== null ? deck.questions[editingIndex] : undefined;

    const questionPayload: NadiaQuizQuestion = {
      id: existingQuestion?.id ?? `custom_q_${Date.now()}`,
      topic: formState.topic.trim() || 'Ulumul Qur’an II',
      questionText: cleanQuestion,
      options: [cleanA, cleanB, cleanC, cleanD],
      correctIndex: safeCorrectIndex,
      explanation: formState.explanation.trim(),
      explanationMode: formState.explanationMode,
      points: safePoints,
      timeLimitSec: safeTimeSec,
    };

    let nextQuestions: NadiaQuizQuestion[];
    let msg: string;

    if (editingIndex !== null && existingQuestion) {
      nextQuestions = deck.questions.map((item, idx) =>
        idx === editingIndex ? questionPayload : item
      );
      msg = `Soal #${editingIndex + 1} berhasil diperbarui dan disimpan ke bank soal.`;
    } else {
      nextQuestions = [...deck.questions, questionPayload];
      msg = `Soal baru #${nextQuestions.length} berhasil ditambahkan ke bank soal.`;
    }

    const nextDeck: NadiaQuizDeck = {
      ...deck,
      questions: nextQuestions,
      questionsPerStudent: Math.max(
        1,
        Math.min(nextQuestions.length, deck.questionsPerStudent)
      ),
    };

    const ok = await persistDeckChanges(nextDeck, msg);
    if (ok) {
      resetFormToCreateMode(nextDeck.defaultTimeSec);
    }
  };

  const handleStartEditQuestion = (index: number) => {
    if (!deck) return;
    const target = deck.questions[index];
    if (!target) return;

    setEditingIndex(index);
    setPendingDeleteIndex(null);
    setErrorMsg(null);
    setFormState({
      topic: target.topic || 'Ulumul Qur’an II',
      questionText: target.questionText,
      optionA: target.options[0] ?? '',
      optionB: target.options[1] ?? '',
      optionC: target.options[2] ?? '',
      optionD: target.options[3] ?? '',
      correctIndex: Math.max(0, Math.min(3, target.correctIndex)),
      explanation: target.explanation ?? '',
      explanationMode: target.explanationMode ?? 'TOGGLE',
      timeLimitSec: target.timeLimitSec ?? deck.defaultTimeSec,
      points: target.points ?? 100,
    });
    setFormTimeInput(String(target.timeLimitSec ?? deck.defaultTimeSec));

    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmDeleteQuestion = async (index: number) => {
    if (!deck) return;
    if (deck.questions.length <= 1) {
      setPendingDeleteIndex(null);
      setErrorMsg('Minimal harus tersisa 1 soal di dalam bank soal.');
      return;
    }

    const nextQuestions = deck.questions.filter((_, idx) => idx !== index);
    const nextCount = Math.max(
      1,
      Math.min(nextQuestions.length, deck.questionsPerStudent)
    );
    const nextDeck: NadiaQuizDeck = {
      ...deck,
      questions: nextQuestions,
      questionsPerStudent: nextCount,
    };

    setPendingDeleteIndex(null);
    const ok = await persistDeckChanges(
      nextDeck,
      `Soal #${index + 1} berhasil dihapus. Total bank soal sekarang ${nextQuestions.length} soal.`
    );
    if (ok) {
      if (editingIndex === index) {
        resetFormToCreateMode(nextDeck.defaultTimeSec);
      } else if (editingIndex !== null && editingIndex > index) {
        setEditingIndex(editingIndex - 1);
      }
    }
  };

  const handleMoveQuestion = async (index: number, dir: -1 | 1) => {
    if (!deck) return;
    const target = index + dir;
    if (target < 0 || target >= deck.questions.length) return;

    const nextQuestions = [...deck.questions];
    const [moved] = nextQuestions.splice(index, 1);
    nextQuestions.splice(target, 0, moved);

    const nextDeck: NadiaQuizDeck = {
      ...deck,
      questions: nextQuestions,
    };
    const ok = await persistDeckChanges(
      nextDeck,
      `Urutan soal #${index + 1} dipindahkan ke posisi #${target + 1}.`
    );
    if (ok && editingIndex === index) {
      setEditingIndex(target);
    } else if (ok && editingIndex === target) {
      setEditingIndex(index);
    }
  };

  const handleIncludeAllQuestions = async () => {
    if (!deck) return;
    const nextDeck: NadiaQuizDeck = {
      ...deck,
      questionsPerStudent: deck.questions.length,
    };
    setQuestionsCountInput(String(deck.questions.length));
    await persistDeckChanges(
      nextDeck,
      `Jumlah pertanyaan yang dimainkan mahasiswi disesuaikan menjadi seluruh ${deck.questions.length} soal.`
    );
  };

  const handleConfirmReset = async () => {
    const token = (await getFreshAdminToken()) ?? adminToken;
    if (!token) return;
    setConfirmResetOpen(false);
    setSaving(true);
    setErrorMsg(null);
    try {
      resetStoredQuizQuestions();
      const restored = await resetQuizDeckToDefault(token);
      syncLocalControls(restored);
      setHeaderDirty(false);
      resetFormToCreateMode(restored.defaultTimeSec);
      setPendingDeleteIndex(null);
      onDeckSaved?.(restored);
      showFeedback(
        `Pengaturan berhasil disinkronkan ke semua peserta! Bank soal direset ke ${restored.questions.length} soal bawaan Ulumul Qur’an II.`
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        logoutAdmin();
        return;
      }
      showError(err instanceof Error ? err.message : 'Gagal mereset soal bawaan.');
    } finally {
      setSaving(false);
    }
  };

  // Event delegation tingkat dokumen agar tombol Simpan Pengaturan & Simpan Soal selalu merespons
  const saveHeaderHandlerRef = useRef<() => Promise<void>>(handleSaveHeaderSettings);
  saveHeaderHandlerRef.current = handleSaveHeaderSettings;
  const saveQuestionHandlerRef = useRef<() => Promise<void>>(handleSubmitQuestionForm);
  saveQuestionHandlerRef.current = handleSubmitQuestionForm;

  useEffect(() => {
    const handleDelegatedClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const actionButton = target?.closest<HTMLButtonElement>('[data-editor-action]');
      if (!actionButton || actionButton.disabled) return;

      const action = actionButton.getAttribute('data-editor-action');
      if (action === 'save-header') {
        event.preventDefault();
        void saveHeaderHandlerRef.current();
      } else if (action === 'save-question') {
        event.preventDefault();
        void saveQuestionHandlerRef.current();
      }
    };

    document.addEventListener('click', handleDelegatedClick);
    return () => document.removeEventListener('click', handleDelegatedClick);
  }, []);

  if (loading || !deck) {
    return (
      <div
        className="rounded-[20px] border border-[#7cc4ff]/22 p-10 text-center text-sm text-[#9ad2ff]"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.7)' }}
      >
        Memuat Kelola Bank Soal...
      </div>
    );
  }

  const activeCount = Math.min(deck.questionsPerStudent, deck.questions.length);
  const qSearch = searchTerm.trim().toLowerCase();
  const filteredEntries = deck.questions
    .map((q, idx) => ({ q, idx }))
    .filter(({ q, idx }) => {
      if (!qSearch) return true;
      return (
        String(idx + 1).includes(qSearch) ||
        q.topic.toLowerCase().includes(qSearch) ||
        q.questionText.toLowerCase().includes(qSearch) ||
        q.options.some((opt) => opt.toLowerCase().includes(qSearch))
      );
    });

  return (
    <div className="relative z-10 space-y-6">
      {notice && (
        <FloatingToast
          type="success"
          message={notice}
          onClose={() => setNotice(null)}
        />
      )}

      {errorMsg && (
        <FloatingToast
          type="error"
          message={errorMsg}
          onClose={() => setErrorMsg(null)}
        />
      )}

      {/* =================================================================== */}
      {/* BAGIAN 1: KENDALI CEPAT KUIS & TOMBOL RESET KE SOAL BAWAAN          */}
      {/* =================================================================== */}
      <section
        className="rounded-[20px] border border-[#7cc4ff]/22 p-5 sm:p-6 space-y-5 backdrop-blur-[12px] text-left"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.74)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#f3cf73]">
              Kelola Bank Soal &amp; Penjelasan (Admin)
            </h2>
            <p className="text-xs text-[#9ad2ff] mt-0.5">
              Tambah, edit, atau hapus soal langsung di sini. Perubahan otomatis tersimpan dan dipakai saat kuis dimulai maupun sedang berjalan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              disabled={saving}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-400/40 bg-rose-500/12 text-xs font-bold text-rose-200 hover:bg-rose-500/22 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset ke Soal Bawaan</span>
            </button>

            <button
              type="button"
              data-editor-action="save-header"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-xl font-extrabold text-xs sm:text-sm text-[#041524] inline-flex items-center gap-1.5 hover:brightness-105 transition-all disabled:opacity-45 whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
              }}
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Menyimpan...'
                  : headerDirty
                  ? 'Simpan Pengaturan*'
                  : 'Simpan Pengaturan'}
              </span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-semibold text-[#9ad2ff]">
              Judul Kuis
            </label>
            <input
              type="text"
              value={deck.title}
              onChange={(e) => {
                setDeck((prev) => (prev ? { ...prev, title: e.target.value } : prev));
                setHeaderDirty(true);
              }}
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
              onChange={(e) => {
                setDeck((prev) => (prev ? { ...prev, subtitle: e.target.value } : prev));
                setHeaderDirty(true);
              }}
              className="w-full min-h-[42px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="flex items-center gap-1 text-xs font-semibold text-[#9ad2ff]">
              <ListOrdered className="w-3.5 h-3.5 text-[#f3cf73]" />
              <span>Jumlah Soal (Maks {deck.questions.length})</span>
            </label>
            <input
              type="number"
              min={1}
              max={deck.questions.length}
              value={questionsCountInput}
              onChange={(e) => {
                const raw = e.target.value;
                setQuestionsCountInput(raw);
                setHeaderDirty(true);
                const parsed = Number(raw);
                if (raw !== '' && Number.isFinite(parsed) && parsed >= 1) {
                  const clamped = Math.min(deck.questions.length, Math.round(parsed));
                  setDeck((prev) =>
                    prev ? { ...prev, questionsPerStudent: clamped } : prev
                  );
                }
              }}
              onBlur={() => {
                const parsed = Number(questionsCountInput);
                const clamped =
                  questionsCountInput !== '' && Number.isFinite(parsed) && parsed >= 1
                    ? Math.min(deck.questions.length, Math.round(parsed))
                    : deck.questionsPerStudent;
                setQuestionsCountInput(String(clamped));
                setDeck((prev) =>
                  prev ? { ...prev, questionsPerStudent: clamped } : prev
                );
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
                  setDeck((prev) => (prev ? { ...prev, timerRule: nextRule } : prev));
                  setHeaderDirty(true);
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
                      setHeaderDirty(true);
                      const parsed = Number(raw);
                      if (raw !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600) {
                        setDeck((prev) =>
                          prev ? { ...prev, defaultTimeSec: Math.round(parsed) } : prev
                        );
                      }
                    }}
                    onBlur={() => {
                      const parsed = Number(globalTimeInput);
                      const clamped =
                        globalTimeInput !== '' &&
                        Number.isFinite(parsed) &&
                        parsed >= 0 &&
                        parsed <= 600
                          ? Math.round(parsed)
                          : deck.defaultTimeSec;
                      setGlobalTimeInput(String(clamped));
                      setDeck((prev) =>
                        prev ? { ...prev, defaultTimeSec: clamped } : prev
                      );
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

      {/* =================================================================== */}
      {/* BAGIAN 2: FORM TAMBAH & EDIT SOAL DI HALAMAN ADMIN                  */}
      {/* =================================================================== */}
      <form
        ref={formSectionRef}
        onSubmit={(e) => e.preventDefault()}
        className="rounded-[22px] border border-[#e5b94c]/35 p-5 sm:p-7 space-y-5 backdrop-blur-[12px] text-left shadow-[0_18px_42px_rgba(0,0,0,0.3)]"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.8)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-[#f3cf73]">
              {editingIndex !== null ? (
                <>
                  <Pencil className="w-4 h-4" />
                  <span>Edit Soal #{editingIndex + 1}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>Form Tambah Soal Baru</span>
                </>
              )}
            </div>
            <p className="text-xs text-[#9ad2ff]">
              {editingIndex !== null
                ? 'Ubah isi pertanyaan, pilihan A–D, kunci jawaban benar, atau pembahasan singkat lalu klik "Simpan Soal".'
                : 'Isi pertanyaan, pilihan A–D, pilih jawaban yang benar, dan pembahasan singkat (opsional), lalu klik "Simpan Soal".'}
            </p>
          </div>

          {editingIndex !== null && (
            <button
              type="button"
              onClick={() => resetFormToCreateMode(deck.defaultTimeSec)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/20 bg-white/[0.06] text-xs font-bold text-white/85 hover:bg-white/12 inline-flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Batal Edit</span>
            </button>
          )}
        </div>

        {/* Baris Pertanyaan */}
        <div className="space-y-1.5">
          <label
            htmlFor="admin-question-text"
            className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]"
          >
            Pertanyaan
          </label>
          <textarea
            id="admin-question-text"
            rows={3}
            value={formState.questionText}
            onChange={(e) =>
              setFormState((prev) => ({ ...prev, questionText: e.target.value }))
            }
            placeholder="Ketik teks pertanyaan di sini..."
            className="w-full rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/70 px-4 py-3 text-[15px] font-semibold text-white leading-relaxed placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
          />
        </div>

        {/* Pilihan Jawaban A, B, C, D */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {(
            [
              { key: 'optionA', letter: 'A', idx: 0 },
              { key: 'optionB', letter: 'B', idx: 1 },
              { key: 'optionC', letter: 'C', idx: 2 },
              { key: 'optionD', letter: 'D', idx: 3 },
            ] as const
          ).map((item) => {
            const isCorrectChoice = formState.correctIndex === item.idx;
            return (
              <div
                key={item.key}
                className={`rounded-xl border p-3.5 space-y-1.5 transition-colors ${
                  isCorrectChoice
                    ? 'border-emerald-400/60 bg-emerald-500/12'
                    : 'border-white/12 bg-[#041524]/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={`admin-opt-${item.letter}`}
                    className="text-xs font-bold text-[#9ad2ff]"
                  >
                    Pilihan Jawaban {item.letter}
                  </label>
                  {isCorrectChoice && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-emerald-300">
                      <Check className="w-3.5 h-3.5" />
                      <span>Kunci Benar</span>
                    </span>
                  )}
                </div>
                <input
                  id={`admin-opt-${item.letter}`}
                  type="text"
                  value={formState[item.key]}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, [item.key]: e.target.value }))
                  }
                  placeholder={`Masukkan pilihan jawaban ${item.letter}...`}
                  className="w-full min-h-[42px] rounded-lg border border-white/15 bg-[#041524]/75 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                />
              </div>
            );
          })}
        </div>

        {/* Pilihan Jawaban Benar (Dropdown A/B/C/D) + Materi + Waktu */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-4 space-y-1.5">
            <label
              htmlFor="admin-correct-select"
              className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]"
            >
              Pilihan Jawaban Benar
            </label>
            <select
              id="admin-correct-select"
              value={formState.correctIndex}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  correctIndex: Number(e.target.value),
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-emerald-400/50 bg-[#041524]/90 px-3.5 py-2 text-sm font-bold text-emerald-300 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            >
              <option value={0}>A — {formState.optionA.trim() || 'Pilihan A'}</option>
              <option value={1}>B — {formState.optionB.trim() || 'Pilihan B'}</option>
              <option value={2}>C — {formState.optionC.trim() || 'Pilihan C'}</option>
              <option value={3}>D — {formState.optionD.trim() || 'Pilihan D'}</option>
            </select>
          </div>

          <div className="sm:col-span-4 space-y-1.5">
            <label
              htmlFor="admin-topic-input"
              className="block text-xs font-semibold text-[#9ad2ff]"
            >
              Materi / Sub-Bab (Opsional)
            </label>
            <input
              id="admin-topic-input"
              type="text"
              value={formState.topic}
              onChange={(e) =>
                setFormState((prev) => ({ ...prev, topic: e.target.value }))
              }
              placeholder="Contoh: Asbabun Nuzul"
              className="w-full min-h-[44px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/70 px-3.5 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="admin-q-time"
              className="block text-xs font-semibold text-[#9ad2ff]"
            >
              Waktu Soal (Detik)
            </label>
            <input
              id="admin-q-time"
              type="number"
              min={0}
              max={600}
              value={formTimeInput}
              onChange={(e) => {
                const raw = e.target.value;
                setFormTimeInput(raw);
                const parsed = Number(raw);
                if (raw !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600) {
                  setFormState((prev) => ({
                    ...prev,
                    timeLimitSec: Math.round(parsed),
                  }));
                }
              }}
              onBlur={() => {
                const parsed = Number(formTimeInput);
                const clamped =
                  formTimeInput !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600
                    ? Math.round(parsed)
                    : formState.timeLimitSec;
                setFormTimeInput(String(clamped));
                setFormState((prev) => ({ ...prev, timeLimitSec: clamped }));
              }}
              className="w-full min-h-[44px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/70 px-3 py-2 text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="admin-q-exp-mode"
              className="block text-xs font-semibold text-[#9ad2ff]"
            >
              Tampil Penjelasan
            </label>
            <select
              id="admin-q-exp-mode"
              value={formState.explanationMode}
              onChange={(e) =>
                setFormState((prev) => ({
                  ...prev,
                  explanationMode: e.target.value as ExplanationDisplayMode,
                }))
              }
              className="w-full min-h-[44px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/90 px-2.5 py-2 text-xs font-semibold text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            >
              <option value="TOGGLE">Tombol Lihat</option>
              <option value="AUTO_AFTER_ANSWER">Otomatis</option>
              <option value="HIDDEN">Disembunyikan</option>
            </select>
          </div>
        </div>

        {/* Pembahasan Singkat (Opsional) */}
        <div className="space-y-1.5">
          <label
            htmlFor="admin-explanation-input"
            className="block text-xs font-semibold text-[#9ad2ff]"
          >
            Pembahasan Singkat (Opsional)
          </label>
          <textarea
            id="admin-explanation-input"
            rows={2}
            value={formState.explanation}
            onChange={(e) =>
              setFormState((prev) => ({ ...prev, explanation: e.target.value }))
            }
            placeholder="Tulis pembahasan atau dalil singkat yang tampil pada soal ini (opsional)..."
            className="w-full rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/70 px-4 py-2.5 text-sm text-white leading-relaxed placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[#9ad2ff]">
            {deck.timerRule === 'GLOBAL'
              ? `Catatan: Waktu kuis aktif saat ini Seragam ${
                  deck.defaultTimeSec === 0 ? 'Tanpa Batas' : `${deck.defaultTimeSec} detik/soal`
                }.`
              : 'Mode aktif: Menggunakan waktu masing-masing soal.'}
          </div>

          <button
            type="button"
            data-editor-action="save-question"
            disabled={saving}
            className="min-h-[46px] px-6 py-2.5 rounded-xl font-extrabold text-sm text-[#041524] inline-flex items-center gap-2 hover:brightness-105 transition-all disabled:opacity-55 cursor-pointer"
            style={{
              background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
            }}
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? 'Menyimpan...'
                : editingIndex !== null
                ? 'Simpan Soal (Perbarui)'
                : 'Simpan Soal'}
            </span>
          </button>
        </div>
      </form>

      {/* =================================================================== */}
      {/* BAGIAN 3: DAFTAR BANK SOAL DI BAWAH FORM ADMIN                      */}
      {/* =================================================================== */}
      <section
        className="rounded-[22px] border border-[#7cc4ff]/22 p-5 sm:p-6 space-y-4 backdrop-blur-[12px] text-left"
        style={{ backgroundColor: 'rgba(11, 45, 74, 0.74)' }}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h3 className="text-base sm:text-lg font-bold text-[#f3cf73]">
              Daftar Bank Soal ({deck.questions.length} Soal Tersimpan)
            </h3>
            <p className="text-xs text-[#9ad2ff]">
              Saat ini mahasiswi memainkan <strong className="text-white">Soal #1–#{activeCount}</strong>.
              {deck.questions.length > activeCount && (
                <>
                  {' '}
                  <button
                    type="button"
                    onClick={() => void handleIncludeAllQuestions()}
                    className="underline font-bold text-[#f3cf73] hover:text-white"
                  >
                    Tampilkan semua {deck.questions.length} soal ke mahasiswi
                  </button>
                </>
              )}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#9ad2ff]/70 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nomor, materi, atau teks soal..."
              className="w-full min-h-[38px] rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/75 pl-9 pr-3 py-1.5 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
            />
          </div>
        </div>

        <div className="space-y-3">
          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center text-sm text-[#9ad2ff]">
              Tidak ada soal yang cocok dengan kata kunci pencarian.
            </div>
          ) : (
            filteredEntries.map(({ q, idx }) => {
              const isActiveInQuiz = idx < activeCount;
              const isBeingEdited = editingIndex === idx;
              const isConfirmingDelete = pendingDeleteIndex === idx;
              const correctLetter = OPTION_LETTERS[q.correctIndex] ?? 'A';
              const effectiveSec =
                deck.timerRule === 'PER_QUESTION' ? q.timeLimitSec : deck.defaultTimeSec;

              return (
                <article
                  key={q.id}
                  className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors ${
                    isBeingEdited
                      ? 'border-[#f3cf73] bg-[#38a3f8]/16'
                      : 'border-white/12 bg-[#041524]/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#e5b94c] text-[#041524] font-extrabold tabular-nums">
                          #{idx + 1}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md border font-bold text-[11px] ${
                            isActiveInQuiz
                              ? 'bg-emerald-500/18 border-emerald-400/45 text-emerald-200'
                              : 'bg-white/[0.06] border-white/15 text-white/65'
                          }`}
                        >
                          {isActiveInQuiz ? 'Tampil di Kuis' : 'Cadangan'}
                        </span>
                        <span className="font-bold text-[#9ad2ff]">{q.topic}</span>
                        <span className="text-white/35">·</span>
                        <span className="text-white/75 tabular-nums">
                          {effectiveSec === 0 ? 'Tanpa batas' : `${effectiveSec} dtk`}
                        </span>
                        <span className="text-white/35">·</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold">
                          <Check className="w-3 h-3" />
                          <span>Jawaban Benar: {correctLetter}</span>
                        </span>
                      </div>

                      <h4 className="text-sm sm:text-[15.5px] font-bold text-white leading-relaxed">
                        {q.questionText}
                      </h4>
                    </div>

                    {/* Tombol Aksi: Urut, Edit, Hapus */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0 || saving}
                        onClick={() => void handleMoveQuestion(idx, -1)}
                        className="h-9 w-9 rounded-lg border border-white/15 text-white/80 hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
                        title="Geser ke atas"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={idx >= deck.questions.length - 1 || saving}
                        onClick={() => void handleMoveQuestion(idx, 1)}
                        className="h-9 w-9 rounded-lg border border-white/15 text-white/80 hover:bg-white/10 disabled:opacity-30 flex items-center justify-center"
                        title="Geser ke bawah"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEditQuestion(idx)}
                        className="h-9 px-3 rounded-lg border border-[#7cc4ff]/40 bg-[#38a3f8]/15 text-[#9ad2ff] hover:text-white hover:bg-[#38a3f8]/25 text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setPendingDeleteIndex(idx)}
                          disabled={deck.questions.length <= 1 || saving}
                          className="h-9 px-3 rounded-lg border border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/25 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-35"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/60 bg-rose-500/20 px-2 py-1">
                          <span className="text-[11px] font-bold text-rose-100">
                            Hapus?
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleConfirmDeleteQuestion(idx)}
                            className="px-2 py-1 rounded bg-rose-500 text-white text-[11px] font-extrabold hover:bg-rose-600"
                          >
                            Ya
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteIndex(null)}
                            className="px-2 py-1 rounded bg-white/15 text-white text-[11px] font-bold hover:bg-white/25"
                          >
                            Batal
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Ringkasan Pilihan A-D dengan Indikator Benar */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options.slice(0, 4).map((optText, optIdx) => {
                      const isKey = optIdx === q.correctIndex;
                      const letter = OPTION_LETTERS[optIdx] ?? String(optIdx + 1);
                      return (
                        <div
                          key={optIdx}
                          className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                            isKey
                              ? 'border-emerald-400/55 bg-emerald-500/14 text-emerald-100 font-semibold'
                              : 'border-white/10 bg-white/[0.03] text-white/75'
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                              isKey
                                ? 'bg-emerald-400 text-[#041524]'
                                : 'bg-white/10 text-[#9ad2ff]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="leading-snug">{optText}</span>
                        </div>
                      );
                    })}
                  </div>

                  {q.explanation.trim().length > 0 && (
                    <div className="rounded-lg border border-[#e5b94c]/30 bg-[#0b2d4a]/55 px-3 py-2 text-xs text-white/85 flex items-start gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-[#f3cf73] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-[#f3cf73]">
                          Pembahasan ({EXPLANATION_MODE_LABELS[q.explanationMode].shortLabel}):{' '}
                        </span>
                        <span>{q.explanation}</span>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>

      {showExportCard && (
        <ExportAppDataCard
          snapshot={deckToAppData(deck)}
          onCopied={(msg) => showFeedback(msg)}
        />
      )}

      {confirmResetOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="max-w-md w-full rounded-[20px] border border-[#e5b94c]/40 p-6 space-y-4 text-left shadow-2xl"
            style={{ backgroundColor: '#07223a' }}
          >
            <h3 className="text-lg font-bold text-white">Reset ke Soal Bawaan?</h3>
            <p className="text-sm text-[#9ad2ff] leading-relaxed">
              Tindakan ini akan mengembalikan seluruh daftar soal menjadi {DEFAULT_NADIA_QUESTIONS.length} soal bawaan materi Ulumul Qur’an II. Soal tambahan atau editan Anda akan digantikan oleh daftar bawaan.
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
                Ya, Reset ke Soal Bawaan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
