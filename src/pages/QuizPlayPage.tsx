import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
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
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
  XCircle,
  ZoomIn,
} from 'lucide-react';
import { ArabicText } from '../components/ArabicText';
import { MidnightWatermark } from '../components/MidnightWatermark';
import { computeMuslimahAvatarId, MuslimahAvatar } from '../components/MuslimahAvatar';
import {
  QuizFeedbackEffects,
  type QuizReactionState,
} from '../components/QuizFeedbackEffects';
import {
  ADMIN_PERMANENT_SETTINGS_KEY,
  APP_DATA_CHANGED_EVENT,
  APP_DATA_STORAGE_KEY,
  getAppData,
  getCurrentSettings,
} from '../lib/appDataStore';
import { setAutoReloadBlocked } from '../lib/appVersion';
import type { DeckTimerRule, NadiaQuizQuestion } from '../lib/nadiaQuizData';
import {
  playCorrectSound,
  playCountdownTickSound,
  playFinishFanfare,
  playTimeoutSound,
  playWrongSound,
  primeQuizAudio,
} from '../lib/quizSounds';
import {
  fetchPublicQuizConfig,
  getInitialPublicQuizConfig,
  registerStudentParticipant,
  subscribeCloudQuizConfig,
  syncSessionDeck,
  syncStudentProgress,
  type PublicQuizConfig,
  type QuestionResultDetail,
  type RegisteredParticipantSession,
} from '../lib/quizStorage';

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

interface AnswerRecord {
  selectedIdx: number | null;
  timedOut: boolean;
  isCorrect: boolean;
  earnedPoints: number;
  responseTimeMs: number | null;
  answeredAtMs: number | null;
}

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function computeAnswerSummary(
  questions: NadiaQuizQuestion[],
  answerMap: Record<string, AnswerRecord>
) {
  let answered = 0;
  let correct = 0;
  let totalScore = 0;
  let streak = 0;
  let bestStreak = 0;

  questions.forEach((q) => {
    const rec = answerMap[q.id];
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
  const questionOutcomes = questions.map((q) => {
    const rec = answerMap[q.id];
    if (!rec) return 'pending' as const;
    if (rec.isCorrect) return 'correct' as const;
    if (rec.timedOut) return 'timeout' as const;
    return 'wrong' as const;
  });

  const questionResults: QuestionResultDetail[] = questions.map((q) => {
    const rec = answerMap[q.id];
    if (!rec) {
      return {
        questionId: q.id,
        outcome: 'pending',
        responseTimeMs: null,
        answeredAtMs: null,
      };
    }
    return {
      questionId: q.id,
      outcome: rec.isCorrect ? 'correct' : rec.timedOut ? 'timeout' : 'wrong',
      responseTimeMs: rec.responseTimeMs,
      answeredAtMs: rec.answeredAtMs,
    };
  });

  return {
    answered,
    correct,
    totalScore,
    currentStreak: streak,
    bestStreak,
    accuracy,
    questionOutcomes,
    questionResults,
  };
}

export const QuizPlayPage: React.FC = () => {
  const stageRootRef = useRef<HTMLDivElement | null>(null);
  const lastWarningKeyRef = useRef<string>('');
  const elapsedMsByQidRef = useRef<Record<string, number>>({});
  const activeVisitRef = useRef<{ qid: string; enteredAtMs: number } | null>(null);
  const sessionDeckUpdatedAtRef = useRef<number>(0);

  // Konfigurasi kuis publik (muat langsung dari localStorage SEBELUM menampilkan halaman awal)
  const [config, setConfig] = useState<PublicQuizConfig>(() => getInitialPublicQuizConfig());
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Fase: ENTRY (Isi Nama Mahasiswi + Avatar Muslimah) -> PLAYING (Soal Berurutan Sama) -> FINISHED
  const [phase, setPhase] = useState<'ENTRY' | 'PLAYING' | 'FINISHED'>('ENTRY');

  // Form Masuk Peserta
  const [nameInput, setNameInput] = useState('');
  const [entryError, setEntryError] = useState<string | null>(null);
  const [startingQuiz, setStartingQuiz] = useState(false);

  // Sesi Peserta Aktif
  const [session, setSession] = useState<RegisteredParticipantSession | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [zoomedText, setZoomedText] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Status Pengerjaan & Timer Independen per Nomor Soal
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, AnswerRecord>>({});
  const [remainingByQid, setRemainingByQid] = useState<Record<string, number>>({});
  const [openExplanationMap, setOpenExplanationMap] = useState<Record<string, boolean>>({});

  // Efek gamifikasi & umpan balik instan ala Quizizz
  const [reaction, setReaction] = useState<QuizReactionState | null>(null);
  const [floatingScore, setFloatingScore] = useState<{
    id: number;
    earned: number;
    bonus: number;
  } | null>(null);
  const [streakAnimKey, setStreakAnimKey] = useState<number>(0);
  const [shakeOptionKey, setShakeOptionKey] = useState<string | null>(null);
  const reactionTimerRef = useRef<number | null>(null);
  const floatScoreTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const sessionRef = useRef<RegisteredParticipantSession | null>(null);
  sessionRef.current = session;
  const answersRef = useRef<Record<string, AnswerRecord>>({});
  answersRef.current = answers;

  const dismissReaction = () => {
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    setReaction(null);
  };

  const clearFeedbackVisuals = () => {
    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    if (floatScoreTimerRef.current) window.clearTimeout(floatScoreTimerRef.current);
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    setReaction(null);
    setFloatingScore(null);
    setShakeOptionKey(null);
  };

  const triggerQuizReaction = (params: {
    kind: 'correct' | 'wrong' | 'timeout';
    earnedPoints?: number;
    speedBonus?: number;
    streakCount?: number;
    shakeKey?: string | null;
  }) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    const earnedPoints = params.earnedPoints ?? 0;
    const speedBonus = params.speedBonus ?? 0;
    const streakCount = params.streakCount ?? 0;

    let message = '';
    if (params.kind === 'correct') {
      const correctPool = [
        'MasyaAllah, Tepat Sekali! 🔥',
        `Luar Biasa! +${earnedPoints} Poin ✨`,
        'Hebat, Pertahankan Streak-mu! 🚀',
        'Jenius! Jawaban Benar! 🎯',
      ];
      message = correctPool[Math.floor(Math.random() * correctPool.length)];
    } else if (params.kind === 'wrong') {
      const wrongPool = [
        'Kurang Tepat, Tetap Semangat! 💪',
        'Hampir Benar! Cek Penjelasannya ya 📖',
      ];
      message = wrongPool[Math.floor(Math.random() * wrongPool.length)];
    } else {
      message = 'Waktu Habis! Cek Penjelasannya ya 📖';
    }

    if (reactionTimerRef.current) window.clearTimeout(reactionTimerRef.current);
    setReaction({
      id,
      kind: params.kind,
      message,
      earnedPoints,
      speedBonus,
      streakCount,
    });
    reactionTimerRef.current = window.setTimeout(() => {
      setReaction((curr) => (curr?.id === id ? null : curr));
    }, 1500);

    if (params.kind === 'correct' && earnedPoints > 0) {
      if (floatScoreTimerRef.current) window.clearTimeout(floatScoreTimerRef.current);
      setFloatingScore({ id, earned: earnedPoints, bonus: speedBonus });
      setStreakAnimKey((k) => k + 1);
      floatScoreTimerRef.current = window.setTimeout(() => {
        setFloatingScore((curr) => (curr?.id === id ? null : curr));
      }, 1500);
    }

    if (params.shakeKey) {
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      setShakeOptionKey(params.shakeKey);
      shakeTimerRef.current = window.setTimeout(() => {
        setShakeOptionKey(null);
      }, 600);
    }
  };

  // Lindungi input nama / progres kuis aktif dari auto-reload versi web
  const shouldBlockAutoReload = phase !== 'ENTRY' || nameInput.trim().length > 0;
  useEffect(() => {
    setAutoReloadBlocked(shouldBlockAutoReload);
    return () => setAutoReloadBlocked(false);
  }, [shouldBlockAutoReload]);

  useEffect(() => {
    let active = true;
    void fetchPublicQuizConfig().then((loaded) => {
      if (!active) return;
      setConfig(loaded);
      setLoadingConfig(false);
    });
    return () => {
      active = false;
    };
  }, []);

  // Sinkronisasi langsung ketika Admin merevisi waktu, jumlah soal, atau bank soal (berlaku untuk semua peserta tanpa terkecuali)
  useEffect(() => {
    let active = true;

    const applySyncedDeckToActiveSession = (synced: {
      questions: NadiaQuizQuestion[];
      timerRule: DeckTimerRule;
      defaultTimeSec: number;
      title: string;
      subtitle: string;
      deckUpdatedAtMs: number;
    }) => {
      const prevSession = sessionRef.current;
      if (!prevSession) return;
      const prevQuestionById = new Map(prevSession.questions.map((q) => [q.id, q]));

      sessionDeckUpdatedAtRef.current = synced.deckUpdatedAtMs;
      lastWarningKeyRef.current = '';

      const nextSession: RegisteredParticipantSession = {
        ...prevSession,
        questions: synced.questions,
        timerRule: synced.timerRule,
        defaultTimeSec: Number(synced.defaultTimeSec),
        title: synced.title,
        subtitle: synced.subtitle,
        deckUpdatedAtMs: synced.deckUpdatedAtMs,
      };
      sessionRef.current = nextSession;
      setSession(nextSession);
      setCurrentIdx((idx) => Math.max(0, Math.min(idx, synced.questions.length - 1)));
      setRemainingByQid((prev) => {
        const next = { ...prev };
        synced.questions.forEach((q) => {
          if (answersRef.current[q.id]) return;

          const prevQ = prevQuestionById.get(q.id);
          const oldLimit = prevQ
            ? prevSession.timerRule === 'PER_QUESTION'
              ? prevQ.timeLimitSec
              : prevSession.defaultTimeSec
            : null;
          const newLimit =
            synced.timerRule === 'PER_QUESTION' ? q.timeLimitSec : Number(synced.defaultTimeSec);

          if (prev[q.id] === undefined || oldLimit === null) {
            next[q.id] = newLimit;
          } else if (oldLimit !== newLimit) {
            if (newLimit === 0) {
              next[q.id] = 0;
            } else if (oldLimit === 0) {
              next[q.id] = newLimit;
            } else {
              const elapsedSec = Math.max(0, oldLimit - prev[q.id]);
              next[q.id] = Math.max(0, newLimit - elapsedSec);
            }
          }
        });
        return next;
      });
      setSyncNotice('Pengaturan waktu, soal, atau penjelasan terbaru dari Admin telah diterapkan.');
      window.setTimeout(() => {
        if (active) setSyncNotice(null);
      }, 4000);
    };

    // 1. Listener Real-Time Firebase Firestore (onSnapshot ke settings/quizConfig)
    const unsubscribeCloud = subscribeCloudQuizConfig(({ config: cloudConfig, deck: cloudDeck, updatedAtMs }) => {
      if (!active) return;
      setConfig(cloudConfig);
      setLoadingConfig(false);

      const currentSession = sessionRef.current;
      const effectiveUpdatedAtMs = updatedAtMs || Date.now();
      if (
        (phase === 'PLAYING' || phase === 'FINISHED') &&
        currentSession &&
        effectiveUpdatedAtMs !== sessionDeckUpdatedAtRef.current
      ) {
        const targetTotal = Math.max(
          1,
          Math.min(cloudDeck.questions.length, Number(cloudDeck.questionsPerStudent) || 1)
        );
        applySyncedDeckToActiveSession({
          questions: cloudDeck.questions.slice(0, targetTotal),
          timerRule: cloudDeck.timerRule,
          defaultTimeSec: Number(cloudDeck.defaultTimeSec),
          title: cloudDeck.title,
          subtitle: cloudDeck.subtitle,
          deckUpdatedAtMs: effectiveUpdatedAtMs,
        });
      }
    });

    const checkDeckUpdates = async () => {
      const fresh = await fetchPublicQuizConfig();
      if (!active) return;
      setConfig(fresh);

      const currentSession = sessionRef.current;
      if (
        (phase === 'PLAYING' || phase === 'FINISHED') &&
        currentSession &&
        typeof fresh.deckUpdatedAtMs === 'number' &&
        fresh.deckUpdatedAtMs > 0 &&
        fresh.deckUpdatedAtMs !== sessionDeckUpdatedAtRef.current
      ) {
        const localData = getAppData();
        if (localData.locallyModified && localData.updatedAtMs >= fresh.deckUpdatedAtMs) {
          const targetTotal = Math.max(
            1,
            Math.min(localData.questions.length, Number(localData.totalQuestions) || 1)
          );
          applySyncedDeckToActiveSession({
            questions: localData.questions.slice(0, targetTotal),
            timerRule: localData.timerRule,
            defaultTimeSec: Number(localData.timePerQuestion),
            title: localData.title,
            subtitle: localData.subtitle,
            deckUpdatedAtMs: localData.updatedAtMs,
          });
          return;
        }

        const synced = await syncSessionDeck(
          currentSession.participantId,
          currentSession.studentToken
        );
        if (!active || !synced) return;
        applySyncedDeckToActiveSession(synced);
      }
    };

    const intervalId = window.setInterval(() => {
      void checkDeckUpdates();
    }, 8000);

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void checkDeckUpdates();
      }
    };

    const handleStorageOrAppDataChange = (event?: StorageEvent) => {
      if (
        event &&
        event.key &&
        event.key !== APP_DATA_STORAGE_KEY &&
        event.key !== ADMIN_PERMANENT_SETTINGS_KEY
      ) {
        return;
      }
      void checkDeckUpdates();
    };

    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);
    window.addEventListener('storage', handleStorageOrAppDataChange);
    window.addEventListener(APP_DATA_CHANGED_EVENT, handleStorageOrAppDataChange as EventListener);

    return () => {
      active = false;
      unsubscribeCloud();
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
      window.removeEventListener('storage', handleStorageOrAppDataChange);
      window.removeEventListener(
        APP_DATA_CHANGED_EVENT,
        handleStorageOrAppDataChange as EventListener
      );
    };
  }, [phase, session?.participantId]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const questions = session?.questions ?? [];
  const activeQuestion: NadiaQuizQuestion | null = questions[currentIdx] ?? null;

  const currentSettings = getCurrentSettings();
  const activeTimerRule: DeckTimerRule =
    session?.timerRule ?? config.timerRule ?? currentSettings.timerRule;
  const activeDefaultSec: number = Number(
    session?.defaultTimeSec ?? config.defaultTimeSec ?? currentSettings.timePerQuestion
  );

  const getQuestionLimitSec = (q: NadiaQuizQuestion | null): number => {
    if (!q) return 0;
    return activeTimerRule === 'PER_QUESTION' ? Number(q.timeLimitSec) : Number(activeDefaultSec);
  };

  const activeLimitSec = getQuestionLimitSec(activeQuestion);
  const activeRecord = activeQuestion ? answers[activeQuestion.id] : undefined;
  const isQuestionResolved = Boolean(activeRecord);

  const timeLeft = activeQuestion
    ? isQuestionResolved
      ? 0
      : (remainingByQid[activeQuestion.id] ?? activeLimitSec)
    : 0;

  // Catat waktu mulai & akumulasi lama menjawab per nomor soal secara presisi
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion || isQuestionResolved) {
      activeVisitRef.current = null;
      return;
    }
    const qid = activeQuestion.id;
    const enteredAtMs = Date.now();
    activeVisitRef.current = { qid, enteredAtMs };

    return () => {
      const visit = activeVisitRef.current;
      if (visit && visit.qid === qid) {
        elapsedMsByQidRef.current[qid] =
          (elapsedMsByQidRef.current[qid] ?? 0) + Math.max(0, Date.now() - visit.enteredAtMs);
        activeVisitRef.current = null;
      }
    };
  }, [phase, activeQuestion?.id, isQuestionResolved]);

  // Countdown tick independen per nomor soal (tidak memengaruhi soal nomor lainnya)
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (isQuestionResolved || activeLimitSec <= 0) return;

    const qid = activeQuestion.id;
    const limit = activeLimitSec;

    const timer = window.setInterval(() => {
      setRemainingByQid((prev) => {
        const current = prev[qid] ?? limit;
        if (current <= 0) return prev;
        return {
          ...prev,
          [qid]: current - 1,
        };
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [phase, activeQuestion, isQuestionResolved, activeLimitSec]);

  // Tangani waktu habis hanya untuk activeQuestion.id yang sisa waktunya benar-benar 0
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion || !session) return;
    if (activeLimitSec <= 0 || isQuestionResolved) return;

    const qid = activeQuestion.id;
    const recordedRemaining = remainingByQid[qid];
    if (recordedRemaining !== 0) return;

    const nowMs = Date.now();
    const nextAnswers: Record<string, AnswerRecord> = {
      ...answers,
      [qid]: {
        selectedIdx: null,
        timedOut: true,
        isCorrect: false,
        earnedPoints: 0,
        responseTimeMs: activeLimitSec * 1000,
        answeredAtMs: nowMs,
      },
    };
    setAnswers(nextAnswers);

    const summary = computeAnswerSummary(session.questions, nextAnswers);
    void syncStudentProgress(session.participantId, session.studentToken, {
      answeredCount: summary.answered,
      correctCount: summary.correct,
      totalScore: summary.totalScore,
      currentStreak: summary.currentStreak,
      bestStreak: summary.bestStreak,
      questionOutcomes: summary.questionOutcomes,
      questionResults: summary.questionResults,
      finished: false,
    });

    if (soundEnabled) {
      playTimeoutSound();
    }
    triggerQuizReaction({ kind: 'timeout' });
    if (activeQuestion.explanationMode === 'AUTO_AFTER_ANSWER') {
      setOpenExplanationMap((prev) => ({ ...prev, [qid]: true }));
    }
  }, [
    phase,
    activeQuestion,
    session,
    activeLimitSec,
    isQuestionResolved,
    remainingByQid,
    answers,
    soundEnabled,
  ]);

  // Putar bunyi peringatan pada 5 detik terakhir (detik 5, 4, 3, 2, 1)
  useEffect(() => {
    if (phase !== 'PLAYING' || !activeQuestion) return;
    if (activeLimitSec <= 0 || isQuestionResolved || !soundEnabled) return;

    if (timeLeft >= 1 && timeLeft <= 5) {
      const key = `${activeQuestion.id}:${timeLeft}`;
      if (lastWarningKeyRef.current !== key) {
        lastWarningKeyRef.current = key;
        playCountdownTickSound(timeLeft);
      }
    }
  }, [phase, activeQuestion, activeLimitSec, isQuestionResolved, soundEnabled, timeLeft]);

  const stats = useMemo(
    () => computeAnswerSummary(questions, answers),
    [questions, answers]
  );

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void stageRootRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleRegisterAndStart = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setEntryError(null);
    const cleanName = nameInput.trim();
    if (cleanName.length < 2) {
      setEntryError('Masukkan nama lengkap mahasiswi minimal 2 karakter.');
      return;
    }

    primeQuizAudio();
    setStartingQuiz(true);
    try {
      let newSession: RegisteredParticipantSession;
      try {
        newSession = await registerStudentParticipant(cleanName);
      } catch (serverErr) {
        // Jika server sementara tidak terjangkau, gunakan APP_DATA terbaru di browser agar kuis tetap berjalan
        const localData = getAppData();
        if (localData.questions.length === 0) {
          throw serverErr;
        }
        const total = Math.max(
          1,
          Math.min(localData.questions.length, Number(localData.totalQuestions) || 1)
        );
        newSession = {
          participantId: `local_${Date.now()}`,
          studentToken: 'local',
          name: cleanName,
          avatarId: computeMuslimahAvatarId(cleanName),
          questions: localData.questions.slice(0, total),
          timerRule: localData.timerRule,
          defaultTimeSec: Number(localData.timePerQuestion),
          title: localData.title,
          subtitle: localData.subtitle,
          deckUpdatedAtMs: localData.updatedAtMs || Date.now(),
        };
      }

      const latestSettings = getCurrentSettings();
      const resolvedDefaultTime = Number(
        Number.isFinite(newSession.defaultTimeSec)
          ? newSession.defaultTimeSec
          : latestSettings.timePerQuestion
      );
      newSession = {
        ...newSession,
        defaultTimeSec: resolvedDefaultTime,
      };

      lastWarningKeyRef.current = '';
      elapsedMsByQidRef.current = {};
      activeVisitRef.current = null;
      sessionDeckUpdatedAtRef.current = newSession.deckUpdatedAtMs ?? config.deckUpdatedAtMs ?? 0;
      const initialRemaining: Record<string, number> = {};
      newSession.questions.forEach((q) => {
        initialRemaining[q.id] =
          newSession.timerRule === 'PER_QUESTION'
            ? Number(q.timeLimitSec)
            : Number(resolvedDefaultTime);
      });
      setSession(newSession);
      setAnswers({});
      setRemainingByQid(initialRemaining);
      setOpenExplanationMap({});
      clearFeedbackVisuals();
      setCurrentIdx(0);
      setPhase('PLAYING');
    } catch (err) {
      setEntryError(
        err instanceof Error ? err.message : 'Gagal memulai sesi kuis. Silakan coba lagi.'
      );
    } finally {
      setStartingQuiz(false);
    }
  };

  const handleSelectOption = (q: NadiaQuizQuestion, optIdx: number) => {
    if (!session || answers[q.id]) return;
    primeQuizAudio();

    const nowMs = Date.now();
    const currentVisitMs =
      activeVisitRef.current && activeVisitRef.current.qid === q.id
        ? Math.max(0, nowMs - activeVisitRef.current.enteredAtMs)
        : 0;
    const totalElapsedMs = (elapsedMsByQidRef.current[q.id] ?? 0) + currentVisitMs;
    const responseTimeMs = Math.max(100, Math.round(totalElapsedMs));
    activeVisitRef.current = null;

    const isCorrect = optIdx === q.correctIndex;
    const basePoints = q.points || 100;
    const limit = getQuestionLimitSec(q);
    const qRemaining = remainingByQid[q.id] ?? limit;
    const speedBonus =
      isCorrect && limit > 0
        ? Math.round((qRemaining / limit) * Math.round(basePoints * 0.25))
        : 0;
    const earnedPoints = isCorrect ? basePoints + speedBonus : 0;

    const nextAnswers: Record<string, AnswerRecord> = {
      ...answers,
      [q.id]: {
        selectedIdx: optIdx,
        timedOut: false,
        isCorrect,
        earnedPoints,
        responseTimeMs,
        answeredAtMs: nowMs,
      },
    };
    setAnswers(nextAnswers);

    const summary = computeAnswerSummary(session.questions, nextAnswers);
    void syncStudentProgress(session.participantId, session.studentToken, {
      answeredCount: summary.answered,
      correctCount: summary.correct,
      totalScore: summary.totalScore,
      currentStreak: summary.currentStreak,
      bestStreak: summary.bestStreak,
      questionOutcomes: summary.questionOutcomes,
      questionResults: summary.questionResults,
      finished: false,
    });

    if (soundEnabled) {
      if (isCorrect) {
        playCorrectSound();
      } else {
        playWrongSound();
      }
    }

    triggerQuizReaction({
      kind: isCorrect ? 'correct' : 'wrong',
      earnedPoints,
      speedBonus,
      streakCount: summary.currentStreak,
      shakeKey: isCorrect ? null : `${q.id}:${optIdx}`,
    });

    if (q.explanationMode === 'AUTO_AFTER_ANSWER') {
      setOpenExplanationMap((prev) => ({ ...prev, [q.id]: true }));
    }
  };

  const handleFinishQuiz = () => {
    clearFeedbackVisuals();
    if (session) {
      const summary = computeAnswerSummary(session.questions, answers);
      void syncStudentProgress(session.participantId, session.studentToken, {
        answeredCount: summary.answered,
        correctCount: summary.correct,
        totalScore: summary.totalScore,
        currentStreak: summary.currentStreak,
        bestStreak: summary.bestStreak,
        questionOutcomes: summary.questionOutcomes,
        questionResults: summary.questionResults,
        finished: true,
      });
    }
    if (soundEnabled) {
      primeQuizAudio();
      playFinishFanfare();
    }
    setPhase('FINISHED');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNewParticipant = () => {
    clearFeedbackVisuals();
    lastWarningKeyRef.current = '';
    elapsedMsByQidRef.current = {};
    activeVisitRef.current = null;
    sessionDeckUpdatedAtRef.current = 0;
    setSession(null);
    setAnswers({});
    setRemainingByQid({});
    setOpenExplanationMap({});
    setCurrentIdx(0);
    setNameInput('');
    setEntryError(null);
    setSyncNotice(null);
    setConfig(getInitialPublicQuizConfig());
    setPhase('ENTRY');
    void fetchPublicQuizConfig().then((fresh) => setConfig(fresh));
  };

  const handleNavigateQuestion = (nextIdx: number) => {
    clearFeedbackVisuals();
    const targetQuestion = questions[nextIdx];
    if (targetQuestion && !answers[targetQuestion.id]) {
      const targetLimitSec = getQuestionLimitSec(targetQuestion);
      setRemainingByQid((prev) =>
        prev[targetQuestion.id] === undefined
          ? { ...prev, [targetQuestion.id]: Number(targetLimitSec) }
          : prev
      );
    }
    setCurrentIdx(nextIdx);
  };

  const isExplanationVisibleFor = (q: NadiaQuizQuestion): boolean => {
    if (q.explanationMode === 'HIDDEN') return false;
    if (!answers[q.id]) return false;
    if (openExplanationMap[q.id]) return true;
    if (q.explanationMode === 'AUTO_AFTER_ANSWER') {
      return true;
    }
    return false;
  };

  const previewAvatarId = useMemo(
    () => computeMuslimahAvatarId(nameInput),
    [nameInput]
  );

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
      {/* FASE 1: PENGISIAN NAMA MAHASISWI + AVATAR MUSLIMAH OTOMATIS */}
      {/* ===================================================================== */}
      {phase === 'ENTRY' && (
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

              <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
                STIU Darul Hikmah
              </span>
            </div>
          </header>

          <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-8 py-8">
            {loadingConfig ? (
              <div
                className="rounded-[22px] border border-[#7cc4ff]/22 p-10 text-center text-sm text-[#9ad2ff]"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.72)' }}
              >
                Menyiapkan sesi pembelajaran...
              </div>
            ) : (
              <div
                className="w-full max-w-xl rounded-[24px] border border-[#7cc4ff]/25 p-6 sm:p-8 space-y-6 shadow-[0_24px_60px_rgba(0,0,0,0.42)] backdrop-blur-[14px] text-left"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.78)' }}
              >
                <div className="text-center space-y-2 border-b border-white/10 pb-5">
                  <div className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
                    {config?.subtitle || 'Kelompok 12 · STIU Darul Hikmah'}
                  </div>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-white">
                    {config?.title || 'Quizizz Review Materi Ulumul Qur’an II'}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#9ad2ff]">
                    Masukkan nama Anda untuk mendapatkan avatar profil muslimah dan memulai {config?.questionsPerStudent ?? 15} soal secara berurutan.
                  </p>
                </div>

                {/* Pratinjau Avatar Muslimah Otomatis */}
                <div className="flex flex-col items-center gap-2.5 py-1">
                  <MuslimahAvatar
                    avatarId={previewAvatarId}
                    name={nameInput.trim() || 'Mahasiswi STIU'}
                    size="xl"
                    animated
                  />
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f3cf73]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {nameInput.trim()
                        ? `Avatar Muslimah untuk ${nameInput.trim()}`
                        : 'Avatar Muslimah otomatis menyesuaikan nama Anda'}
                    </span>
                  </div>
                </div>

                {entryError && (
                  <div className="rounded-xl border border-rose-400/50 bg-rose-500/18 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-200">
                    {entryError}
                  </div>
                )}

                <form onSubmit={(e) => void handleRegisterAndStart(e)} className="space-y-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="student-name-input"
                      className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]"
                    >
                      Nama Lengkap Mahasiswi
                    </label>
                    <input
                      id="student-name-input"
                      type="text"
                      value={nameInput}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        setEntryError(null);
                      }}
                      placeholder="Contoh: Aisyah Humaira"
                      maxLength={60}
                      autoFocus
                      className="w-full min-h-[48px] rounded-xl border border-[#7cc4ff]/35 bg-[#041524]/75 px-4 py-3 text-base font-semibold text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                    />
                  </div>

                  {/* Info Pengaturan Kuis oleh Admin (Read-only bagi Mahasiswi) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-white/12 bg-[#041524]/55 px-4 py-3 flex items-center gap-3">
                      <Trophy className="w-4 h-4 text-[#f3cf73] shrink-0" />
                      <div>
                        <div className="text-[11px] text-white/60">Paket Soal Kelas</div>
                        <div className="text-xs font-bold text-white">
                          {Number(config.questionsPerStudent)} Pertanyaan Berurutan
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-white/12 bg-[#041524]/55 px-4 py-3 flex items-center gap-3">
                      <Clock className="w-4 h-4 text-[#7cc4ff] shrink-0" />
                      <div>
                        <div className="text-[11px] text-white/60">Waktu (Diatur Admin)</div>
                        <div className="text-xs font-bold text-white">
                          {config.timerRule === 'PER_QUESTION'
                            ? 'Sesuai Durasi Tiap Soal'
                            : Number(config.defaultTimeSec) === 0
                            ? 'Tanpa Batas Waktu'
                            : `${Number(config.defaultTimeSec)} Detik / Soal`}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Efek Suara Benar, Salah & Peringatan 5 Detik */}
                  <div className="flex items-center justify-between gap-4 rounded-xl border border-white/12 bg-[#041524]/55 px-4 py-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {soundEnabled ? (
                        <Volume2 className="w-4 h-4 text-[#f3cf73] shrink-0" />
                      ) : (
                        <VolumeX className="w-4 h-4 text-white/50 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-white/90">
                        Efek Suara Benar, Salah &amp; 5 Detik Terakhir
                      </span>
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
                      className={`min-h-[34px] px-3.5 py-1 rounded-lg border text-xs font-bold shrink-0 transition-colors ${
                        soundEnabled
                          ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                          : 'bg-white/[0.05] border-white/15 text-white/70'
                      }`}
                    >
                      {soundEnabled ? 'Aktif' : 'Mati'}
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      void handleRegisterAndStart();
                    }}
                    disabled={startingQuiz}
                    className="w-full min-h-[52px] px-6 py-3.5 rounded-[14px] font-extrabold text-[15.5px] text-[#041524] flex items-center justify-center gap-2 shadow-[0_12px_28px_rgba(229,185,76,0.28)] hover:brightness-105 transition-all disabled:opacity-55 cursor-pointer"
                    style={{
                      background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                    }}
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>
                      {startingQuiz
                        ? `Menyiapkan ${config?.questionsPerStudent ?? 15} Soal...`
                        : `Mulai Pembelajaran (${config?.questionsPerStudent ?? 15} Soal)`}
                    </span>
                  </button>
                </form>
              </div>
            )}
          </main>
        </>
      )}

      {/* ===================================================================== */}
      {/* FASE 2: PERMAINAN QUIZIZZ (15 SOAL UNIK PER MAHASISWI) */}
      {/* ===================================================================== */}
      {phase === 'PLAYING' && session && activeQuestion && (
        <>
          <header
            className="relative z-20 border-b border-[#7cc4ff]/18 backdrop-blur-md"
            style={{ backgroundColor: 'rgba(4, 21, 36, 0.88)' }}
          >
            <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
              {/* Kiri: Nomor Soal, Streak Meter, Timer (Diatur Admin) */}
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <div className="h-9 sm:h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 flex items-center text-xs sm:text-sm font-bold tabular-nums shrink-0">
                  {currentIdx + 1}/{questions.length}
                </div>

                {/* Streak Meter khas Quizizz */}
                <div
                  key={`streak-pill-${streakAnimKey}`}
                  className={`hidden md:flex items-center gap-2.5 h-10 px-3.5 rounded-xl bg-white/[0.08] border min-w-[180px] transition-colors ${
                    stats.currentStreak > 0
                      ? 'border-[#e5b94c]/55'
                      : 'border-white/15'
                  } ${streakAnimKey > 0 && stats.currentStreak > 0 ? 'animate-quiz-streak-pop' : ''}`}
                >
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
                    <Flame
                      className={`w-3.5 h-3.5 ${
                        stats.currentStreak > 0 ? 'fill-current text-amber-400' : ''
                      }`}
                    />
                    {stats.currentStreak}
                  </span>
                </div>

                {/* Penghitung Waktu Mundur (Read-only bagi Peserta) */}
                <div
                  className={`h-9 sm:h-10 px-3 rounded-xl border text-xs sm:text-sm font-bold tabular-nums inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                    activeLimitSec > 0 && timeLeft <= 5 && !isQuestionResolved
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                      : 'bg-white/[0.08] border-white/15 text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 text-[#f3cf73]" />
                  <span>
                    {activeLimitSec <= 0 ? '∞' : formatTimerClock(timeLeft)}
                  </span>
                </div>
              </div>

              {/* Kanan: Profil Mahasiswi Berhijab, Benar, Skor Koin, Layar Penuh */}
              <div className="flex items-center gap-2 shrink-0 min-w-0">
                <div className="flex items-center gap-2 h-9 sm:h-10 pl-1.5 pr-3 rounded-xl bg-white/[0.08] border border-[#7cc4ff]/25 min-w-0">
                  <MuslimahAvatar
                    avatarId={session.avatarId}
                    name={session.name}
                    size="sm"
                    animated
                    className="!w-7 !h-7"
                  />
                  <span className="text-xs font-bold text-white truncate max-w-[90px] sm:max-w-[160px]">
                    {session.name}
                  </span>
                </div>

                <div className="hidden sm:flex items-center gap-1.5 h-9 sm:h-10 px-3 rounded-xl bg-white/[0.08] border border-white/15 text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{stats.correct} Benar</span>
                </div>

                <div className="h-9 sm:h-10 px-3 rounded-xl bg-white/[0.08] border border-[#e5b94c]/35 flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#f3cf73] tabular-nums shrink-0">
                  <Coins className="w-4 h-4" />
                  <span>{stats.totalScore}</span>
                </div>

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

          {/* Efek Confetti & Popup Reaksi Instan Quizizz */}
          <QuizFeedbackEffects reaction={reaction} onDismiss={dismissReaction} />

          {/* Panggung Utama Quizizz */}
          <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 py-4 sm:py-6 flex flex-col justify-between gap-4">
            {syncNotice && (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/18 px-4 py-2.5 text-xs font-semibold text-emerald-200 text-left">
                {syncNotice}
              </div>
            )}

            {/* Kotak Pertanyaan */}
            <div
              className="relative rounded-[20px] border border-[#7cc4ff]/22 px-5 py-6 sm:px-9 sm:py-8 shadow-[0_18px_45px_rgba(0,0,0,0.35)] backdrop-blur-[14px] space-y-4 flex flex-col justify-between"
              style={{ backgroundColor: 'rgba(7, 34, 58, 0.84)' }}
            >
              {floatingScore && (
                <div
                  key={`float-${floatingScore.id}`}
                  aria-hidden="true"
                  className="animate-quiz-float-score pointer-events-none absolute top-3 right-5 z-20 rounded-xl border border-emerald-300/75 bg-emerald-500/95 px-3.5 py-1.5 text-xs sm:text-sm font-extrabold text-[#041524] shadow-[0_10px_24px_rgba(16,185,129,0.45)] tabular-nums"
                >
                  +{floatingScore.earned}
                  {floatingScore.bonus > 0 ? ` (+${floatingScore.bonus} Bonus Cepat)` : ''}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-[13px]">
                  <span className="font-extrabold text-[#f3cf73] tracking-wide">
                    SOAL {currentIdx + 1} DARI {questions.length}
                  </span>
                  <span className="text-white/35">·</span>
                  <span className="font-semibold text-[#9ad2ff]">{activeQuestion.topic}</span>
                </div>
                <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-[#9ad2ff] tabular-nums">
                  <Clock className="w-3.5 h-3.5 text-[#f3cf73]" />
                  <span>
                    {activeLimitSec <= 0 ? 'Tanpa Batas Waktu' : `Waktu: ${activeLimitSec} Detik`}
                  </span>
                </div>
              </div>

              <div className="py-2 sm:py-4">
                <ArabicText
                  as="p"
                  text={activeQuestion.questionText}
                  className={`block w-full text-left font-bold text-white leading-[1.6] ${
                    zoomedText ? 'text-[21px] sm:text-[23px]' : 'text-[18px] sm:text-[20px]'
                  }`}
                />
              </div>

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
                          Waktu Habis untuk Soal #{currentIdx + 1} · Jawaban benar adalah pilihan{' '}
                          {activeQuestion.correctIndex + 1} (soal lainnya tetap dapat dijawab)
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
                </div>
              )}
            </div>

            {/* 4 Kotak Jawaban Berwarna ala Quizizz */}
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
                const isShaking = shakeOptionKey === `${activeQuestion.id}:${optIdx}`;

                let opacityClass = 'opacity-100';
                let ringClass = '';
                let cardBg = palette.bg;
                let cardBorder = palette.border;

                if (isQuestionResolved) {
                  if (isCorrectOpt) {
                    opacityClass = 'opacity-100 scale-[1.015]';
                    ringClass = 'ring-4 ring-emerald-300 shadow-[0_14px_34px_rgba(16,185,129,0.45)]';
                    cardBg = '#059669';
                    cardBorder = '#6ee7b7';
                  } else if (isPickedOpt) {
                    opacityClass = 'opacity-100';
                    ringClass = 'ring-4 ring-rose-300 shadow-[0_12px_28px_rgba(244,63,94,0.4)]';
                    cardBg = '#be123c';
                    cardBorder = '#fda4af';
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
                      isShaking ? 'animate-quiz-shake' : ''
                    } ${
                      isQuestionResolved
                        ? `${opacityClass} ${ringClass} cursor-default`
                        : 'hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 cursor-pointer'
                    }`}
                    style={{
                      backgroundColor: cardBg,
                      borderColor: cardBorder,
                    }}
                  >
                    <div className="w-full flex items-center justify-between gap-2 mb-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-white/90">
                        {isQuestionResolved && isCorrectOpt ? (
                          <>
                            <CheckCircle2 className="w-4 h-4 text-emerald-100 shrink-0" />
                            <span>Benar</span>
                          </>
                        ) : isQuestionResolved && isPickedOpt ? (
                          <>
                            <XCircle className="w-4 h-4 text-rose-100 shrink-0" />
                            <span>Pilihan Anda</span>
                          </>
                        ) : (
                          <span>Opsi {String.fromCharCode(65 + optIdx)}</span>
                        )}
                      </span>
                      <span
                        className="w-6 h-6 rounded-md border border-white/30 flex items-center justify-center text-xs font-extrabold text-white tabular-nums shrink-0"
                        style={{ backgroundColor: palette.badgeBg }}
                      >
                        {optIdx + 1}
                      </span>
                    </div>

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

            {/* Panel Penjelasan Per Pertanyaan */}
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
                  </div>

                  {activeQuestion.explanation.trim().length > 0 ? (
                    <ArabicText
                      as="p"
                      text={activeQuestion.explanation}
                      className="block w-full text-left text-[14.5px] text-white/90 leading-[1.65]"
                    />
                  ) : (
                    <p className="text-[14px] text-white/70">
                      Penjelasan untuk pertanyaan ini belum ditambahkan oleh Admin.
                    </p>
                  )}
                </div>
              )}

            {/* Bar Kontrol Bawah */}
            <div
              className="rounded-[18px] border border-[#7cc4ff]/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 backdrop-blur-md"
              style={{ backgroundColor: 'rgba(4, 21, 36, 0.78)' }}
            >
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
                  title="Aktif/nonaktifkan bunyi"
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
                    disabled={!isQuestionResolved}
                    onClick={() => {
                      if (!isQuestionResolved) return;
                      setOpenExplanationMap((prev) => ({
                        ...prev,
                        [activeQuestion.id]: !isExplanationVisibleFor(activeQuestion),
                      }));
                    }}
                    title={
                      isQuestionResolved
                        ? 'Buka atau tutup penjelasan soal ini'
                        : 'Jawab pertanyaan terlebih dahulu untuk membuka penjelasan'
                    }
                    className={`h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                      !isQuestionResolved
                        ? 'border-white/15 bg-white/[0.04] text-white/45 opacity-45 cursor-not-allowed'
                        : 'border-[#e5b94c]/45 bg-[#e5b94c]/12 text-[#f3cf73] hover:bg-[#e5b94c]/22 cursor-pointer'
                    }`}
                  >
                    {isQuestionResolved && isExplanationVisibleFor(activeQuestion) ? (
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

              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => handleNavigateQuestion(Math.max(0, currentIdx - 1))}
                  className="h-10 px-3.5 rounded-xl border border-[#7cc4ff]/30 text-xs font-bold text-[#9ad2ff] hover:bg-white/[0.08] disabled:opacity-35 inline-flex items-center gap-1"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>

                {currentIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleNavigateQuestion(Math.min(questions.length - 1, currentIdx + 1))
                    }
                    className="h-10 px-4 rounded-xl font-extrabold text-xs text-[#041524] inline-flex items-center gap-1 hover:brightness-105 cursor-pointer"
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
                    className="h-10 px-4 rounded-xl font-extrabold text-xs text-[#041524] inline-flex items-center gap-1.5 hover:brightness-105 cursor-pointer"
                    style={{
                      background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                    }}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Selesai &amp; Lihat Ringkasan</span>
                  </button>
                )}
              </div>
            </div>

            {/* Strip Nomor Soal */}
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
                    onClick={() => handleNavigateQuestion(idx)}
                    className={`min-w-[34px] h-[34px] px-2 rounded-lg border text-xs font-bold tabular-nums transition-colors ${cls}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}

              {currentIdx === questions.length - 1 && (
                <button
                  type="button"
                  onClick={handleFinishQuiz}
                  className="ml-2 h-[34px] px-3 rounded-lg border border-[#e5b94c]/55 bg-[#e5b94c]/15 text-xs font-bold text-[#f3cf73] hover:bg-[#e5b94c]/25 cursor-pointer"
                >
                  Lihat Ringkasan
                </button>
              )}
            </div>
          </main>
        </>
      )}

      {/* ===================================================================== */}
      {/* FASE 3: RINGKASAN HASIL AKHIR PESERTA */}
      {/* ===================================================================== */}
      {phase === 'FINISHED' && session && (
        <main className="relative z-10 flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6">
          <section
            className="rounded-[22px] border border-[#e5b94c]/40 p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-[14px] space-y-6"
            style={{ backgroundColor: 'rgba(11, 45, 74, 0.8)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#7cc4ff]/15 pb-5">
              <div className="flex items-center gap-4 text-left">
                <MuslimahAvatar
                  avatarId={session.avatarId}
                  name={session.name}
                  size="lg"
                  animated
                />
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
                    Selesai · {session.subtitle}
                  </p>
                  <h1 className="font-editorial text-2xl sm:text-3xl font-extrabold text-white">
                    {session.name}
                  </h1>
                  <p className="text-sm text-[#9ad2ff]">
                    {stats.correct} benar dari {questions.length} soal · Akurasi {stats.accuracy}%
                  </p>
                </div>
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
                onClick={handleNewParticipant}
                className="min-h-[44px] px-5 py-2.5 rounded-xl font-bold text-sm text-[#041524] flex items-center gap-2 hover:brightness-105 transition-all"
                style={{ background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)' }}
              >
                <UserPlus className="w-4 h-4" />
                <span>Peserta Baru / Mulai Lagi</span>
              </button>

              <Link
                to="/"
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#7cc4ff]/30 bg-white/[0.06] text-sm font-semibold text-[#9ad2ff] hover:text-white flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Kembali ke Sampul</span>
              </Link>
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-bold text-[#f3cf73] text-left px-1">
              Ulasan Jawaban Anda ({questions.length} Soal)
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
    </div>
  );
};
