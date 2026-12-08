import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Eye,
  EyeOff,
  Flame,
  Maximize2,
  Minimize2,
  Pause,
  PenLine,
  Play,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trophy,
  Volume2,
  VolumeX,
  X,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { ArabicText } from '../components/ArabicText';
import { MidnightWatermark } from '../components/MidnightWatermark';
import {
  EXPLANATION_MODE_LABELS,
  type ExplanationDisplayMode,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from '../lib/nadiaQuizData';
import {
  playCorrectSound,
  playCountdownTickSound,
  playFinishFanfare,
  playTimeoutSound,
  playWrongSound,
  primeQuizAudio,
} from '../lib/quizSounds';
import { loadQuizDeck, saveQuizDeck } from '../lib/quizStorage';

const OPTION_TILE_PALETTES = [
  {
    bg: '#165b9c',
    border: '#49a6ff',
    badgeBg: 'rgba(4, 21, 36, 0.34)',
  },
  {
    bg: '#12737b',
    border: '#38d2c6',
    badgeBg: 'rgba(4, 21, 36, 0.34)',
  },
  {
    bg: '#b67d18',
    border: '#f3cf73',
    badgeBg: 'rgba(4, 21, 36, 0.32)',
  },
  {
    bg: '#a5314d',
    border: '#fb7185',
    badgeBg: 'rgba(4, 21, 36, 0.34)',
  },
  {
    bg: '#4e4494',
    border: '#a59bf8',
    badgeBg: 'rgba(4, 21, 36, 0.34)',
  },
  {
    bg: '#1f7053',
    border: '#4ade80',
    badgeBg: 'rgba(4, 21, 36, 0.34)',
  },
];

const TIMER_PRESETS = [
  { label: 'Tanpa Batas', value: 0 },
  { label: '15 Detik', value: 15 },
  { label: '30 Detik', value: 30 },
  { label: '45 Detik', value: 45 },
  { label: '60 Detik', value: 60 },
  { label: '90 Detik', value: 90 },
  { label: '120 Detik', value: 120 },
];

type TimerRule = 'GLOBAL' | 'PER_QUESTION';

interface AnswerRecord {
  selectedIdx: number | null; // null berarti waktu habis
  timedOut: boolean;
  isCorrect: boolean;
  earnedPoints: number;
}

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const QuizPlayPage: React.FC = () => {
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const lastWarningKeyRef = useRef<string>('');

  const [deck, setDeck] = useState<NadiaQuizDeck | null>(null);
  const [loading, setLoading] = useState(true);

  // Fase permainan: LOBBY (pengaturan waktu & suara) -> PLAYING -> FINISHED
  const [phase, setPhase] = useState<'LOBBY' | 'PLAYING' | 'FINISHED'>('LOBBY');

  // Pengaturan yang bisa dipilih sendiri seperti Quizizz
  const [timerRule, setTimerRule] = useState<TimerRule>('GLOBAL');
  const [globalTimeSec, setGlobalTimeSec] = useState<number>(30);
  const [customSecInput, setCustomSecInput] = useState<string>('30');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [zoomedText, setZoomedText] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Status pengerjaan
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>({});
  const [timeLeft, setTimeLeft] = useState<number>(30);
  const [paused, setPaused] = useState<boolean>(false);
  const [showTimerModal, setShowTimerModal] = useState<boolean>(false);

  // Pengaturan & tampilan penjelasan per pertanyaan
  const [openExplanationMap, setOpenExplanationMap] = useState<Record<string, boolean>>({});
  const [openSettingId, setOpenSettingId] = useState<string | null>(null);
  const [draftExplanation, setDraftExplanation] = useState<string>('');
  const [draftMode, setDraftMode] = useState<ExplanationDisplayMode>('TOGGLE');
  const [savingSetting, setSavingSetting] = useState<boolean>(false);
  const [settingNotice, setSettingNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void loadQuizDeck().then((loaded) => {
      if (!active) return;
      setDeck(loaded);
      const initialSec = loaded.defaultTimeSec ?? 30;
      setGlobalTimeSec(initialSec);
      setCustomSecInput(String(initialSec || 30));
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const questions = deck?.questions ?? [];
  const activeQuestion: NadiaQuizQuestion | null = questions[currentIdx] ?? null;

  const getQuestionLimitSec = (q: NadiaQuizQuestion | null): number => {
    if (!q) return 0;
    return timerRule === 'PER_QUESTION' ? q.timeLimitSec : globalTimeSec;
  };

  const activeLimitSec = getQuestionLimitSec(activeQuestion);
  const activeRecord = activeQuestion ? answers[activeQuestion.id] : undefined;
  const isQuestionResolved = Boolean(activeRecord);

  // Reset countdown saat pindah soal atau mengubah pengaturan waktu
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (answers[activeQuestion.id]) {
      setTimeLeft(0);
      return;
    }
    setTimeLeft(getQuestionLimitSec(activeQuestion));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, currentIdx, activeQuestion?.id, timerRule, globalTimeSec]);

  // Countdown tick setiap 1 detik
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (isQuestionResolved || paused || showTimerModal) return;
    if (activeLimitSec <= 0) return;

    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, activeQuestion, isQuestionResolved, paused, showTimerModal, activeLimitSec]);

  // Tangani saat waktu habis (timeLeft === 0)
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (activeLimitSec <= 0 || isQuestionResolved || timeLeft > 0) return;

    setAnswers((prev) => {
      if (prev[activeQuestion.id]) return prev;
      return {
        ...prev,
        [activeQuestion.id]: {
          selectedIdx: null,
          timedOut: true,
          isCorrect: false,
          earnedPoints: 0,
        },
      };
    });

    if (soundEnabled) {
      playTimeoutSound();
    }
    if (activeQuestion.explanationMode === 'AUTO_AFTER_ANSWER') {
      setOpenExplanationMap((prev) => ({ ...prev, [activeQuestion.id]: true }));
    }
  }, [phase, activeQuestion, activeLimitSec, isQuestionResolved, timeLeft, soundEnabled]);

  // Putar bunyi peringatan pada 5 detik terakhir (detik 5, 4, 3, 2, 1)
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (activeLimitSec <= 0 || isQuestionResolved || paused || showTimerModal || !soundEnabled) {
      return;
    }
    if (timeLeft >= 1 && timeLeft <= 5) {
      const key = `${activeQuestion.id}:${timeLeft}`;
      if (lastWarningKeyRef.current !== key) {
        lastWarningKeyRef.current = key;
        playCountdownTickSound(timeLeft);
      }
    }
  }, [
    phase,
    activeQuestion,
    activeLimitSec,
    isQuestionResolved,
    paused,
    showTimerModal,
    soundEnabled,
    timeLeft,
  ]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let totalScore = 0;
    let streak = 0;
    let bestStreak = 0;

    questions.forEach((q) => {
      const rec = answers[q.id];
      if (rec) {
        answered += 1;
        totalScore += rec.earnedPoints;
        if (rec.isCorrect) {
          correct += 1;
          streak += 1;
          if (streak > bestStreak) bestStreak = streak;
        } else {
          streak = 0;
        }
      }
    });

    const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0;

    return {
      answered,
      correct,
      totalScore,
      currentStreak: streak,
      bestStreak,
      accuracy,
    };
  }, [questions, answers]);

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void stageRootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleStartGame = () => {
    primeQuizAudio();
    lastWarningKeyRef.current = '';
    setAnswers({});
    setOpenExplanationMap({});
    setOpenSettingId(null);
    setCurrentIdx(0);
    setPaused(false);
    setPhase('PLAYING');
    if (questions[0]) {
      setTimeLeft(getQuestionLimitSec(questions[0]));
    }
  };

  const handleSelectOption = (q: NadiaQuizQuestion, optIdx: number) => {
    if (answers[q.id]) return;
    primeQuizAudio();

    const isCorrect = optIdx === q.correctIndex;
    const basePoints = q.points || 100;
    const limit = getQuestionLimitSec(q);
    // Bonus kecepatan ringan bergaya Quizizz jika memakai timer
    const speedBonus =
      isCorrect && limit > 0
        ? Math.round((timeLeft / limit) * Math.round(basePoints * 0.25))
        : 0;
    const earnedPoints = isCorrect ? basePoints + speedBonus : 0;

    setAnswers((prev) => ({
      ...prev,
      [q.id]: {
        selectedIdx: optIdx,
        timedOut: false,
        isCorrect,
        earnedPoints,
      },
    }));

    if (soundEnabled) {
      if (isCorrect) {
        playCorrectSound();
      } else {
        playWrongSound();
      }
    }

    if (q.explanationMode === 'AUTO_AFTER_ANSWER') {
      setOpenExplanationMap((prev) => ({ ...prev, [q.id]: true }));
    }
  };

  const handleResetSingleQuestion = (q: NadiaQuizQuestion) => {
    lastWarningKeyRef.current = '';
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[q.id];
      return next;
    });
    setPaused(false);
    setTimeLeft(getQuestionLimitSec(q));
  };

  const handleFinishQuiz = () => {
    if (soundEnabled) {
      primeQuizAudio();
      playFinishFanfare();
    }
    setPhase('FINISHED');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenInlineSetting = (q: NadiaQuizQuestion) => {
    if (openSettingId === q.id) {
      setOpenSettingId(null);
      return;
    }
    setDraftExplanation(q.explanation);
    setDraftMode(q.explanationMode);
    setSettingNotice(null);
    setOpenSettingId(q.id);
  };

  const handleSaveInlineSetting = async (q: NadiaQuizQuestion) => {
    if (!deck) return;
    setSavingSetting(true);
    setSettingNotice(null);
    try {
      const updatedQuestions = deck.questions.map((item) =>
        item.id === q.id
          ? {
              ...item,
              explanation: draftExplanation,
              explanationMode: draftMode,
            }
          : item
      );
      const res = await saveQuizDeck({
        ...deck,
        questions: updatedQuestions,
      });
      setDeck(res.deck);

      if (draftMode === 'HIDDEN') {
        setOpenExplanationMap((prev) => ({ ...prev, [q.id]: false }));
      } else if (draftMode === 'AUTO_AFTER_ANSWER' && answers[q.id]) {
        setOpenExplanationMap((prev) => ({ ...prev, [q.id]: true }));
      } else if (draftExplanation.trim().length > 0) {
        setOpenExplanationMap((prev) => ({ ...prev, [q.id]: true }));
      }

      setSettingNotice(
        res.savedToServer ? 'Pengaturan tersimpan.' : 'Tersimpan di perangkat.'
      );
      window.setTimeout(() => {
        setSettingNotice(null);
        setOpenSettingId(null);
      }, 850);
    } finally {
      setSavingSetting(false);
    }
  };

  const isExplanationVisibleFor = (q: NadiaQuizQuestion): boolean => {
    if (q.explanationMode === 'HIDDEN') return false;
    if (openExplanationMap[q.id]) return true;
    if (q.explanationMode === 'AUTO_AFTER_ANSWER' && Boolean(answers[q.id])) {
      return true;
    }
    return false;
  };

  const applyCustomTimer = (rawValue: string) => {
    setCustomSecInput(rawValue);
    const parsed = Number(rawValue);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 600) {
      setTimerRule('GLOBAL');
      setGlobalTimeSec(Math.round(parsed));
    }
  };

  const timerProgressPct =
    activeLimitSec > 0 ? Math.max(0, Math.min(100, (timeLeft / activeLimitSec) * 100)) : 100;

  return (
    <div
      ref={stageRootRef}
      className="relative min-h-[100dvh] w-full text-white flex flex-col overflow-x-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #0e3a5e 0%, #07223a 60%, #041524 100%)',
      }}
    >
      <MidnightWatermark opacityClass="opacity-[0.07]" />

      {/* ===================================================================== */}
      {/* FASE 1: LOBBY PENGATURAN WAKTU & MULAI QUIZIZZ */}
      {/* ===================================================================== */}
      {phase === 'LOBBY' && (
        <>
          <header
            className="relative z-20 border-b border-[#7cc4ff]/20 backdrop-blur-md"
            style={{ backgroundColor: 'rgba(4, 21, 36, 0.78)' }}
          >
            <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
              <Link
                to="/"
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#9ad2ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Sampul Cover</span>
              </Link>

              <Link
                to="/editor"
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#7cc4ff]/35 bg-[#0b2d4a]/85 text-[#9ad2ff] hover:text-white hover:border-[#7cc4ff]/65 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <PenLine className="w-4 h-4" />
                <span>Edit &amp; Tambah Soal</span>
              </Link>
            </div>
          </header>

          <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-8">
            {loading ? (
              <div
                className="rounded-[22px] border border-[#7cc4ff]/22 p-10 text-center text-sm text-[#9ad2ff]"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.72)' }}
              >
                Memuat permainan Quizizz...
              </div>
            ) : (
              <div
                className="w-full max-w-2xl rounded-[24px] border border-[#7cc4ff]/25 p-6 sm:p-8 space-y-6 shadow-[0_24px_60px_rgba(0,0,0,0.4)] backdrop-blur-[14px] text-left"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.76)' }}
              >
                <div className="space-y-1.5 border-b border-white/10 pb-5">
                  <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
                    {deck?.subtitle || 'Kelompok 12 · STIU Darul Hikmah'}
                  </div>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-white">
                    {deck?.title || 'Quizizz Review Materi Ulumul Qur’an II'}
                  </h1>
                  <p className="text-sm text-[#9ad2ff]">
                    {questions.length} pertanyaan pilihan ganda siap dimainkan · Atur waktu dan efek suara sebelum memulai.
                  </p>
                </div>

                {/* Pengaturan Waktu Bergaya Quizizz */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#f3cf73]" />
                      <span>Pengaturan Waktu Per Pertanyaan</span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setTimerRule((r) => (r === 'GLOBAL' ? 'PER_QUESTION' : 'GLOBAL'))
                      }
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition-colors ${
                        timerRule === 'PER_QUESTION'
                          ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                          : 'bg-white/[0.05] border-white/15 text-[#9ad2ff] hover:text-white'
                      }`}
                    >
                      {timerRule === 'PER_QUESTION'
                        ? 'Aktif: Sesuai Waktu Tiap Soal'
                        : 'Mode: Pilih Sendiri'}
                    </button>
                  </div>

                  {timerRule === 'GLOBAL' ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {TIMER_PRESETS.map((preset) => {
                          const active = globalTimeSec === preset.value;
                          return (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => {
                                setGlobalTimeSec(preset.value);
                                setCustomSecInput(String(preset.value));
                              }}
                              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                                active
                                  ? 'bg-[#e5b94c] border-[#f3cf73] text-[#041524]'
                                  : 'bg-white/[0.05] border-white/15 text-white/85 hover:bg-white/[0.1]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}

                        <div className="flex items-center gap-1.5 rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/70 px-3 min-h-[42px]">
                          <input
                            type="number"
                            min={0}
                            max={600}
                            value={customSecInput}
                            onChange={(e) => applyCustomTimer(e.target.value)}
                            aria-label="Atur waktu sendiri dalam detik"
                            className="w-full bg-transparent text-xs font-bold text-[#f3cf73] tabular-nums focus:outline-none"
                          />
                          <span className="text-[11px] font-semibold text-[#9ad2ff] shrink-0">
                            dtk
                          </span>
                        </div>
                      </div>
                      <p className="text-xs text-white/65">
                        {globalTimeSec === 0
                          ? 'Tanpa batas waktu — Anda bebas mengatur kapan pindah ke soal berikutnya.'
                          : `Setiap pertanyaan memiliki waktu ${globalTimeSec} detik (bisa dijeda atau diubah kapan saja).`}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/55 p-3.5 text-xs text-[#9ad2ff]">
                      Menggunakan durasi waktu yang diatur masing-masing pada tiap pertanyaan di halaman Edit Soal.
                    </div>
                  )}
                </div>

                {/* Pengaturan Efek Suara Benar & Salah */}
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/12 bg-[#041524]/55 p-4">
                  <div className="flex items-center gap-3 min-w-0">
                    {soundEnabled ? (
                      <Volume2 className="w-5 h-5 text-[#f3cf73] shrink-0" />
                    ) : (
                      <VolumeX className="w-5 h-5 text-white/50 shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-white">
                        Efek Suara Jawaban Benar &amp; Salah
                      </div>
                      <div className="text-xs text-white/65">
                        Memutar bunyi otomatis saat jawaban benar, salah, atau waktu habis.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !soundEnabled;
                      setSoundEnabled(next);
                      if (next) {
                        primeQuizAudio();
                        playCorrectSound();
                      }
                    }}
                    className={`min-h-[38px] px-4 py-1.5 rounded-xl border text-xs font-bold shrink-0 transition-colors ${
                      soundEnabled
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                        : 'bg-white/[0.05] border-white/15 text-white/70'
                    }`}
                  >
                    {soundEnabled ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={handleStartGame}
                    disabled={questions.length === 0}
                    className="flex-1 min-h-[52px] px-6 py-3.5 rounded-[14px] font-extrabold text-[15.5px] text-[#041524] flex items-center justify-center gap-2 shadow-[0_12px_28px_rgba(229,185,76,0.28)] hover:brightness-105 transition-all disabled:opacity-50"
                    style={{
                      background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                    }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Mulai Quizizz ({questions.length} Soal)</span>
                  </button>

                  <Link
                    to="/editor"
                    className="min-h-[52px] px-5 py-3.5 rounded-[14px] border border-[#7cc4ff]/35 bg-white/[0.05] text-[#9ad2ff] hover:text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
                  >
                    <PenLine className="w-4 h-4" />
                    <span>Atur &amp; Edit Soal</span>
                  </Link>
                </div>
              </div>
            )}
          </main>
        </>
      )}

      {/* ===================================================================== */}
      {/* FASE 2: PERMAINAN QUIZIZZ (PERSIS LAYOUT QUIZIZZ + TEMA MIDNIGHT NAVY) */}
      {/* ===================================================================== */}
      {phase === 'PLAYING' && activeQuestion && (
        <>
          {/* Top HUD Quizizz */}
          <header
            className="relative z-20 border-b border-[#7cc4ff]/18 backdrop-blur-md"
            style={{ backgroundColor: 'rgba(4, 21, 36, 0.88)' }}
          >
            <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
              {/* Kiri: Pause, Counter Soal, Streak Meter, Timer */}
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  disabled={activeLimitSec <= 0 || isQuestionResolved}
                  title={paused ? 'Lanjutkan waktu' : 'Jeda waktu'}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.08] border border-white/15 hover:bg-white/[0.15] flex items-center justify-center text-white disabled:opacity-40 shrink-0"
                >
                  {paused ? <Play className="w-4 h-4 fill-current" /> : <Pause className="w-4 h-4" />}
                </button>

                <div className="h-9 sm:h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 flex items-center text-xs sm:text-sm font-bold tabular-nums shrink-0">
                  {currentIdx + 1}/{questions.length}
                </div>

                {/* Streak Meter khas Quizizz */}
                <div className="hidden md:flex items-center gap-2.5 h-10 px-3.5 rounded-xl bg-white/[0.08] border border-white/15 min-w-[185px]">
                  <span className="text-xs font-bold text-[#9ad2ff]">Streak</span>
                  <div className="flex-1 grid grid-cols-3 gap-1">
                    {[1, 2, 3].map((step) => (
                      <span
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          stats.currentStreak >= step ? 'bg-[#e5b94c]' : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#f3cf73] tabular-nums">
                    <Flame className="w-3.5 h-3.5" />
                    {stats.currentStreak}
                  </span>
                </div>

                {/* Tombol Pengaturan Waktu & Hitung Mundur */}
                <button
                  type="button"
                  onClick={() => setShowTimerModal(true)}
                  className={`h-9 sm:h-10 px-3 rounded-xl border text-xs sm:text-sm font-bold tabular-nums inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                    activeLimitSec > 0 && timeLeft <= 5 && !isQuestionResolved
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                      : 'bg-white/[0.08] border-white/15 text-white hover:border-[#7cc4ff]/50'
                  }`}
                  title="Klik untuk ubah pengaturan waktu"
                >
                  <Clock className="w-3.5 h-3.5 text-[#f3cf73]" />
                  <span>
                    {activeLimitSec <= 0
                      ? '∞'
                      : paused
                      ? `${formatTimerClock(timeLeft)} (Jeda)`
                      : formatTimerClock(timeLeft)}
                  </span>
                </button>
              </div>

              {/* Kanan: Benar, Skor Koin, Edit, Layar Penuh */}
              <div className="flex items-center gap-2 shrink-0">
                <div className="hidden sm:flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-xs font-bold text-emerald-300 tabular-nums">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{stats.correct} Benar</span>
                </div>

                <div className="h-9 sm:h-10 px-3.5 rounded-xl bg-white/[0.08] border border-[#e5b94c]/35 flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#f3cf73] tabular-nums shrink-0">
                  <Coins className="w-4 h-4" />
                  <span>{stats.totalScore}</span>
                </div>

                <Link
                  to="/editor"
                  className="hidden sm:inline-flex h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 hover:border-[#7cc4ff]/50 items-center gap-1.5 text-xs font-semibold text-[#9ad2ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
                  title="Edit atau tambah pertanyaan"
                >
                  <PenLine className="w-3.5 h-3.5" />
                  <span>Edit Soal</span>
                </Link>

                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/[0.08] border border-white/15 hover:bg-white/[0.15] flex items-center justify-center text-white shrink-0"
                  title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-4 h-4" />
                  ) : (
                    <Maximize2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {/* Garis Timer Tipis di Bawah HUD Bar seperti Quizizz */}
            {activeLimitSec > 0 && (
              <div className="w-full h-1.5 bg-[#041524]">
                <div
                  className="h-full transition-all duration-500 ease-linear"
                  style={{
                    width: `${isQuestionResolved ? 0 : timerProgressPct}%`,
                    backgroundColor:
                      timeLeft <= 5 ? '#fb7185' : timeLeft <= 10 ? '#e5b94c' : '#38a3f8',
                  }}
                />
              </div>
            )}
          </header>

          {/* Panggung Utama Quizizz */}
          <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 flex flex-col justify-between gap-4">
            {/* Panggung Atas: Kotak Pertanyaan */}
            <div
              className="rounded-[20px] border border-[#7cc4ff]/22 px-5 py-6 sm:px-9 sm:py-8 shadow-[0_18px_45px_rgba(0,0,0,0.35)] backdrop-blur-[14px] space-y-4 flex flex-col justify-between"
              style={{ backgroundColor: 'rgba(7, 34, 58, 0.84)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px]">
                  <span className="font-extrabold text-[#f3cf73] tracking-wide">
                    SOAL {currentIdx + 1} DARI {questions.length}
                  </span>
                  <span className="text-white/35">·</span>
                  <span className="font-semibold text-[#9ad2ff]">{activeQuestion.topic}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleOpenInlineSetting(activeQuestion)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      openSettingId === activeQuestion.id
                        ? 'bg-[#e5b94c] border-[#f3cf73] text-[#041524]'
                        : 'bg-white/[0.06] border-[#7cc4ff]/25 text-[#9ad2ff] hover:text-white'
                    }`}
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>Atur Penjelasan</span>
                  </button>
                </div>
              </div>

              {/* Panel Pengaturan Penjelasan Per Pertanyaan */}
              {openSettingId === activeQuestion.id && (
                <div className="rounded-2xl border border-[#e5b94c]/45 bg-[#041524]/90 p-4 sm:p-5 space-y-4 text-left">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#f3cf73]">
                      Pengaturan Penjelasan · Soal #{currentIdx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenSettingId(null)}
                      className="p-1 text-white/60 hover:text-white"
                      aria-label="Tutup pengaturan"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(['TOGGLE', 'AUTO_AFTER_ANSWER', 'HIDDEN'] as ExplanationDisplayMode[]).map(
                      (modeKey) => {
                        const active = draftMode === modeKey;
                        const info = EXPLANATION_MODE_LABELS[modeKey];
                        return (
                          <button
                            key={modeKey}
                            type="button"
                            onClick={() => setDraftMode(modeKey)}
                            className={`px-3 py-2.5 rounded-xl border text-left transition-colors ${
                              active
                                ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                                : 'bg-white/[0.04] border-white/12 text-white/75 hover:bg-white/[0.08]'
                            }`}
                          >
                            <div className="text-xs font-bold flex items-center justify-between gap-1">
                              <span>{info.shortLabel}</span>
                              {active && <Check className="w-3.5 h-3.5 text-[#f3cf73]" />}
                            </div>
                            <div className="text-[11px] text-white/65 mt-0.5 leading-snug">
                              {info.description}
                            </div>
                          </button>
                        );
                      }
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={draftExplanation}
                    onChange={(e) => setDraftExplanation(e.target.value)}
                    placeholder="Isi penjelasan materi Anda sendiri untuk soal ini..."
                    className="w-full rounded-xl border border-[#7cc4ff]/25 bg-[#0b2d4a]/75 px-3.5 py-2.5 text-sm text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-emerald-300">
                      {settingNotice || ''}
                    </span>
                    <button
                      type="button"
                      disabled={savingSetting}
                      onClick={() => void handleSaveInlineSetting(activeQuestion)}
                      className="min-h-[38px] px-4 py-2 rounded-xl font-bold text-xs text-[#041524] inline-flex items-center gap-1.5"
                      style={{
                        background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                      }}
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingSetting ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Pertanyaan: Rata Kiri & Ukuran Font Seragam */}
              <div className="py-2 sm:py-4">
                <ArabicText
                  as="p"
                  text={activeQuestion.questionText}
                  className={`block w-full text-left font-bold text-white leading-[1.6] ${
                    zoomedText ? 'text-[21px] sm:text-[23px]' : 'text-[18px] sm:text-[20px]'
                  }`}
                />
              </div>

              {/* Banner Status Benar / Salah / Waktu Habis */}
              {isQuestionResolved && activeRecord && (
                <div
                  className={`rounded-xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold ${
                    activeRecord.isCorrect
                      ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    {activeRecord.isCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Jawaban Benar! +{activeRecord.earnedPoints} Poin</span>
                      </>
                    ) : activeRecord.timedOut ? (
                      <>
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>
                          Waktu Habis · Jawaban benar adalah pilihan{' '}
                          {activeQuestion.correctIndex + 1}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>
                          Kurang Tepat · Jawaban benar adalah pilihan{' '}
                          {activeQuestion.correctIndex + 1}
                        </span>
                      </>
                    )}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleResetSingleQuestion(activeQuestion)}
                    className="text-xs font-semibold text-white/85 hover:text-white underline underline-offset-4"
                  >
                    Coba Ulang Soal Ini
                  </button>
                </div>
              )}
            </div>

            {/* Panggung Bawah: 4 Kotak Jawaban Berwarna ala Quizizz (Ukuran Font Sama Semua) */}
            <div
              className={`grid gap-3 sm:gap-4 items-stretch ${
                activeQuestion.options.length <= 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : activeQuestion.options.length === 3
                  ? 'grid-cols-1 md:grid-cols-3'
                  : activeQuestion.options.length === 4
                  ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                  : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {activeQuestion.options.map((opt, optIdx) => {
                const palette = OPTION_TILE_PALETTES[optIdx % OPTION_TILE_PALETTES.length];
                const isCorrectOpt = optIdx === activeQuestion.correctIndex;
                const isPickedOpt =
                  isQuestionResolved && activeRecord?.selectedIdx === optIdx;

                let opacityClass = 'opacity-100';
                let ringClass = '';
                if (isQuestionResolved) {
                  if (isCorrectOpt) {
                    opacityClass = 'opacity-100 scale-[1.01]';
                    ringClass = 'ring-3 ring-emerald-300 shadow-[0_12px_30px_rgba(16,185,129,0.35)]';
                  } else if (isPickedOpt) {
                    opacityClass = 'opacity-95';
                    ringClass = 'ring-3 ring-rose-300';
                  } else {
                    opacityClass = 'opacity-35';
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    disabled={isQuestionResolved}
                    onClick={() => handleSelectOption(activeQuestion, optIdx)}
                    className={`relative rounded-[16px] border-2 p-4 sm:p-5 min-h-[120px] sm:min-h-[168px] flex flex-col justify-between text-left transition-all duration-150 ${
                      isQuestionResolved
                        ? `${opacityClass} ${ringClass} cursor-default`
                        : 'hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 cursor-pointer'
                    }`}
                    style={{
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                    }}
                  >
                    {/* Pojok Kanan Atas: Nomor Kotak 1, 2, 3, 4 seperti Quizizz */}
                    <div className="w-full flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                        {isQuestionResolved && isCorrectOpt
                          ? 'Benar'
                          : isQuestionResolved && isPickedOpt
                          ? 'Pilihan Anda'
                          : `Opsi ${String.fromCharCode(65 + optIdx)}`}
                      </span>
                      <span
                        className="w-6 h-6 rounded-md border border-white/30 flex items-center justify-center text-xs font-extrabold text-white tabular-nums shrink-0"
                        style={{ backgroundColor: palette.badgeBg }}
                      >
                        {optIdx + 1}
                      </span>
                    </div>

                    {/* Teks Jawaban — Font Seragam 15px (atau 17px saat Zoom), Rata Kiri */}
                    <div className="flex-1 flex items-center w-full">
                      <ArabicText
                        as="p"
                        text={opt}
                        className={`block w-full text-left font-medium text-white leading-[1.55] ${
                          zoomedText ? 'text-[17px]' : 'text-[15px]'
                        }`}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Panel Penjelasan Per Pertanyaan (jika dibuka / otomatis) */}
            {activeQuestion.explanationMode !== 'HIDDEN' &&
              isExplanationVisibleFor(activeQuestion) && (
                <div
                  className="rounded-[18px] border border-[#e5b94c]/45 p-4 sm:p-5 space-y-2 text-left backdrop-blur-[12px]"
                  style={{ backgroundColor: 'rgba(4, 21, 36, 0.85)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[#f3cf73]">
                      <BookOpen className="w-4 h-4" />
                      <span>Penjelasan Soal #{currentIdx + 1}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleOpenInlineSetting(activeQuestion)}
                      className="text-xs font-semibold text-[#9ad2ff] hover:text-white hover:underline"
                    >
                      {activeQuestion.explanation.trim()
                        ? 'Edit Penjelasan'
                        : 'Isi Penjelasan'}
                    </button>
                  </div>

                  {activeQuestion.explanation.trim().length > 0 ? (
                    <ArabicText
                      as="p"
                      text={activeQuestion.explanation}
                      className="block w-full text-left text-[14.5px] text-white/90 leading-[1.65]"
                    />
                  ) : (
                    <p className="text-[14px] text-white/70">
                      Penjelasan untuk pertanyaan ini belum diisi. Klik{' '}
                      <button
                        type="button"
                        onClick={() => handleOpenInlineSetting(activeQuestion)}
                        className="font-bold text-[#f3cf73] underline underline-offset-4"
                      >
                        Isi Penjelasan
                      </button>{' '}
                      untuk menulis penjelasan Anda sendiri.
                    </p>
                  )}
                </div>
              )}

            {/* Bar Kontrol Bawah: Tombol Suara & Zoom (Kiri seperti Screenshot) + Lihat Penjelasan & Navigasi (Kanan) */}
            <div
              className="rounded-[18px] border border-[#7cc4ff]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
              style={{ backgroundColor: 'rgba(4, 21, 36, 0.78)' }}
            >
              {/* Kiri: Tombol Suara & Zoom + Tombol Penjelasan */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    setSoundEnabled(next);
                    if (next) {
                      primeQuizAudio();
                      playCorrectSound();
                    }
                  }}
                  className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    soundEnabled
                      ? 'bg-white/[0.1] border-[#e5b94c]/45 text-[#f3cf73]'
                      : 'bg-white/[0.04] border-white/15 text-white/60'
                  }`}
                  title="Aktif/nonaktifkan bunyi benar & salah"
                >
                  {soundEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {soundEnabled ? 'Suara Aktif' : 'Suara Mati'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setZoomedText((z) => !z)}
                  className={`h-10 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                    zoomedText
                      ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                      : 'bg-white/[0.06] border-white/15 text-[#9ad2ff] hover:text-white'
                  }`}
                  title="Perbesar teks soal & jawaban"
                >
                  <ZoomIn className="w-4 h-4" />
                  <span className="hidden sm:inline">Perbesar</span>
                </button>

                {activeQuestion.explanationMode !== 'HIDDEN' && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenExplanationMap((prev) => ({
                        ...prev,
                        [activeQuestion.id]: !isExplanationVisibleFor(activeQuestion),
                      }))
                    }
                    className="h-10 px-3.5 rounded-xl border border-[#e5b94c]/45 bg-[#e5b94c]/12 text-[#f3cf73] hover:bg-[#e5b94c]/22 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    {isExplanationVisibleFor(activeQuestion) ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Tutup Penjelasan</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Lihat Penjelasan</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Kanan: Navigasi Soal Sebelumnya / Berikutnya / Selesai */}
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => {
                    setCurrentIdx((i) => Math.max(0, i - 1));
                    setOpenSettingId(null);
                  }}
                  className="h-10 px-3.5 rounded-xl border border-[#7cc4ff]/30 text-xs font-bold text-[#9ad2ff] hover:bg-white/[0.08] disabled:opacity-35 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentIdx((i) => Math.min(questions.length - 1, i + 1));
                      setOpenSettingId(null);
                    }}
                    className="h-10 px-4 rounded-xl font-extrabold text-xs text-[#041524] inline-flex items-center gap-1 hover:brightness-105"
                    style={{
                      background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                    }}
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishQuiz}
                    className="h-10 px-4 rounded-xl font-extrabold text-xs text-[#041524] inline-flex items-center gap-1.5 hover:brightness-105"
                    style={{
                      background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                    }}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Selesai &amp; Hasil</span>
                  </button>
                )}
              </div>
            </div>

            {/* Strip Nomor Soal untuk Lompat Cepat */}
            <div className="flex flex-wrap items-center justify-center gap-1.5 pb-2">
              {questions.map((q, idx) => {
                const rec = answers[q.id];
                const isCurrent = idx === currentIdx;

                let cls = 'bg-white/[0.06] text-white/70 border-white/15 hover:bg-white/[0.14]';
                if (isCurrent) {
                  cls = 'bg-[#e5b94c] text-[#041524] border-[#f3cf73] font-extrabold';
                } else if (rec?.isCorrect) {
                  cls = 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50';
                } else if (rec) {
                  cls = 'bg-rose-500/25 text-rose-200 border-rose-400/50';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      setOpenSettingId(null);
                    }}
                    className={`min-w-[34px] h-[34px] px-2 rounded-lg border text-xs font-bold tabular-nums transition-colors ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleFinishQuiz}
                className="ml-2 h-[34px] px-3 rounded-lg border border-[#7cc4ff]/30 text-xs font-semibold text-[#9ad2ff] hover:text-white hover:bg-white/[0.08]"
              >
                Lihat Ringkasan
              </button>
            </div>
          </main>
        </>
      )}

      {/* ===================================================================== */}
      {/* FASE 3: RINGKASAN HASIL AKHIR QUIZIZZ */}
      {/* ===================================================================== */}
      {phase === 'FINISHED' && (
        <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          <section
            className="rounded-[22px] border border-[#e5b94c]/40 p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-[14px] space-y-6"
            style={{ backgroundColor: 'rgba(11, 45, 74, 0.8)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#7cc4ff]/15 pb-5">
              <div className="space-y-1 text-left">
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
                  Selesai · {deck?.subtitle || 'Kelompok 12'}
                </p>
                <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-white">
                  Ringkasan Hasil Quizizz
                </h1>
                <p className="text-sm text-[#9ad2ff]">
                  {stats.correct} benar dari {questions.length} soal · Akurasi {stats.accuracy}%
                </p>
              </div>

              <div className="rounded-2xl border border-[#e5b94c]/45 bg-[#041524]/70 px-6 py-4 text-center shrink-0">
                <div className="text-xs font-semibold text-[#9ad2ff]">Total Skor</div>
                <div className="text-3xl font-extrabold text-[#f3cf73] tabular-nums leading-tight">
                  {stats.totalScore}
                </div>
                <div className="text-xs text-white/75 tabular-nums mt-0.5">
                  Streak Terbaik: {stats.bestStreak}x
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleStartGame}
                className="min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-sm text-[#041524] flex items-center gap-2 hover:brightness-105 transition-all"
                style={{ background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)' }}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Main Ulang Quizizz</span>
              </button>

              <button
                type="button"
                onClick={() => setPhase('LOBBY')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#7cc4ff]/35 bg-white/[0.06] text-[#9ad2ff] hover:text-white text-sm font-semibold flex items-center gap-2"
              >
                <Clock className="w-4 h-4" />
                <span>Atur Waktu Ulang</span>
              </button>

              <Link
                to="/editor"
                className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#7cc4ff]/35 bg-white/[0.06] text-[#9ad2ff] hover:text-white text-sm font-semibold flex items-center gap-2"
              >
                <PenLine className="w-4 h-4" />
                <span>Edit &amp; Tambah Soal</span>
              </Link>

              <Link
                to="/"
                className="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold text-white/80 hover:text-white hover:underline underline-offset-4 flex items-center"
              >
                Sampul Cover
              </Link>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#f3cf73] text-left px-1">
              Ulasan Jawaban &amp; Penjelasan ({questions.length} Soal)
            </h2>

            {questions.map((q, idx) => {
              const rec = answers[q.id];
              const isAnswered = Boolean(rec);

              return (
                <article
                  key={q.id}
                  className="rounded-[20px] border border-[#7cc4ff]/20 p-5 sm:p-7 space-y-4 text-left backdrop-blur-[12px]"
                  style={{ backgroundColor: 'rgba(11, 45, 74, 0.72)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div className="text-[13px] font-bold text-[#9ad2ff]">
                      PERTANYAAN #{idx + 1} · {q.topic}
                    </div>
                    {rec?.isCorrect ? (
                      <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Benar (+{rec.earnedPoints})</span>
                      </div>
                    ) : rec?.timedOut ? (
                      <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-amber-300">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>Waktu Habis</span>
                      </div>
                    ) : isAnswered ? (
                      <div className="inline-flex items-center gap-1.5 text-[13px] font-bold text-rose-300">
                        <XCircle className="w-4 h-4 shrink-0" />
                        <span>Kurang Tepat</span>
                      </div>
                    ) : (
                      <div className="text-[13px] font-semibold text-white/60">Belum Dijawab</div>
                    )}
                  </div>

                  <ArabicText
                    as="p"
                    text={q.questionText}
                    className="block w-full text-left text-[18px] font-bold text-white leading-[1.6]"
                  />

                  <div className="space-y-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isCorrectOpt = optIdx === q.correctIndex;
                      const isPickedOpt = rec?.selectedIdx === optIdx;

                      let rowClass = 'border-white/12 bg-white/[0.04] text-white/85 font-medium';
                      let badgeClass = 'bg-white/10 border-white/20 text-[#9ad2ff]';

                      if (isCorrectOpt) {
                        rowClass = 'border-emerald-400/55 bg-emerald-500/18 text-white font-semibold';
                        badgeClass = 'bg-emerald-500 border-emerald-400 text-[#041524]';
                      } else if (isPickedOpt && !isCorrectOpt) {
                        rowClass = 'border-rose-400/55 bg-rose-500/18 text-rose-100 font-medium';
                        badgeClass = 'bg-rose-500 border-rose-400 text-white';
                      }

                      return (
                        <div
                          key={optIdx}
                          className={`px-4 py-3.5 rounded-xl border text-left flex items-start gap-3.5 ${rowClass}`}
                        >
                          <span
                            className={`w-7 h-7 rounded-lg border flex items-center justify-center text-[13px] font-bold shrink-0 mt-0.5 ${badgeClass}`}
                          >
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                          <div className="flex-1 min-w-0 space-y-1 text-left">
                            <ArabicText
                              as="p"
                              text={opt}
                              className="block w-full text-left text-[15px] leading-[1.55]"
                            />
                            {(isPickedOpt || isCorrectOpt) && (
                              <div className="flex flex-wrap gap-3 text-[12px] font-bold">
                                {isPickedOpt && (
                                  <span
                                    className={
                                      isCorrectOpt ? 'text-emerald-300' : 'text-rose-300'
                                    }
                                  >
                                    Pilihan Anda
                                  </span>
                                )}
                                {isCorrectOpt && (
                                  <span className="text-emerald-300">Kunci Jawaban Benar</span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {q.explanationMode !== 'HIDDEN' && q.explanation.trim().length > 0 && (
                    <div className="rounded-xl bg-[#041524]/60 border border-[#e5b94c]/30 p-4 space-y-1.5 text-left">
                      <div className="text-[13px] font-bold text-[#f3cf73]">Penjelasan</div>
                      <ArabicText
                        as="p"
                        text={q.explanation}
                        className="block w-full text-left text-[14.5px] text-white/90 leading-[1.6]"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        </main>
      )}

      {/* Modal Ubah Pengaturan Waktu di Tengah Permainan */}
      {showTimerModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="max-w-lg w-full rounded-[22px] border border-[#e5b94c]/40 p-6 space-y-5 text-left shadow-2xl"
            style={{ backgroundColor: '#07223a' }}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-[#f3cf73] flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>Pengaturan Waktu Quizizz</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowTimerModal(false)}
                className="p-1 text-white/70 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTimerRule('GLOBAL')}
                className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold ${
                  timerRule === 'GLOBAL'
                    ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                    : 'bg-white/[0.04] border-white/15 text-white/75'
                }`}
              >
                Pilih Sendiri (Semua Soal)
              </button>
              <button
                type="button"
                onClick={() => setTimerRule('PER_QUESTION')}
                className={`flex-1 py-2.5 px-3 rounded-xl border text-xs font-bold ${
                  timerRule === 'PER_QUESTION'
                    ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                    : 'bg-white/[0.04] border-white/15 text-white/75'
                }`}
              >
                Ikuti Pengaturan Tiap Soal
              </button>
            </div>

            {timerRule === 'GLOBAL' ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TIMER_PRESETS.map((preset) => {
                  const active = globalTimeSec === preset.value;
                  return (
                    <button
                      key={preset.value}
                      type="button"
                      onClick={() => {
                        setGlobalTimeSec(preset.value);
                        setCustomSecInput(String(preset.value));
                      }}
                      className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-bold ${
                        active
                          ? 'bg-[#e5b94c] border-[#f3cf73] text-[#041524]'
                          : 'bg-white/[0.05] border-white/15 text-white/85 hover:bg-white/[0.1]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <div className="flex items-center gap-1 rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/70 px-2.5 min-h-[40px]">
                  <input
                    type="number"
                    min={0}
                    max={600}
                    value={customSecInput}
                    onChange={(e) => applyCustomTimer(e.target.value)}
                    className="w-full bg-transparent text-xs font-bold text-[#f3cf73] tabular-nums focus:outline-none"
                  />
                  <span className="text-[11px] text-[#9ad2ff]">dtk</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#9ad2ff]">
                Durasi waktu mengikuti pengaturan masing-masing soal di halaman Edit Soal.
              </p>
            )}

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowTimerModal(false)}
                className="min-h-[42px] px-5 py-2 rounded-xl font-bold text-xs text-[#041524]"
                style={{
                  background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                }}
              >
                Terapkan Waktu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
