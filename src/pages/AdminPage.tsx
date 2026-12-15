import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Flame,
  ListChecks,
  LogOut,
  PenLine,
  Radio,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AdminAuthGate } from '../components/AdminAuthGate';
import { ExportAppDataCard } from '../components/ExportAppDataCard';
import { FloatingToast } from '../components/FloatingToast';
import { MidnightWatermark } from '../components/MidnightWatermark';
import { MuslimahAvatar } from '../components/MuslimahAvatar';
import { QuizBankEditorPanel } from '../components/QuizBankEditorPanel';
import { useAdminAuth } from '../context/AdminAuthContext';
import {
  deckToAppData,
  getAppData,
  getCurrentSettings,
  savePermanentAdminSettings,
  setAppData,
} from '../lib/appDataStore';
import { setAutoReloadBlocked } from '../lib/appVersion';
import type { DeckTimerRule, NadiaQuizDeck } from '../lib/nadiaQuizData';
import {
  clearAdminParticipants,
  deleteAdminParticipant,
  fetchAdminParticipantsSnapshot,
  loadQuizDeck,
  subscribeCloudQuizConfig,
  updateAdminSettings,
  type AdminParticipantRecord,
  type QuestionOutcome,
  type QuestionResultDetail,
} from '../lib/quizStorage';

const ADMIN_TIME_PRESETS = [
  { label: 'Tanpa Batas', value: 0 },
  { label: '15 Detik', value: 15 },
  { label: '20 Detik', value: 20 },
  { label: '30 Detik', value: 30 },
  { label: '45 Detik', value: 45 },
  { label: '60 Detik', value: 60 },
  { label: '90 Detik', value: 90 },
  { label: '120 Detik', value: 120 },
];

type AdminTab = 'SCOREBOARD' | 'PER_QUESTION' | 'PARTICIPANTS' | 'SETTINGS' | 'EDITOR';
type StatusFilter = 'ALL' | 'FINISHED' | 'PLAYING';

function formatDateTimeId(ms: number): string {
  try {
    return new Date(ms).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

function formatTimeHmsId(ms: number | null): string {
  if (!ms || !Number.isFinite(ms)) return '-';
  try {
    return new Date(ms).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '-';
  }
}

function formatResponseSpeedMs(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return '-';
  const seconds = ms / 1000;
  return `${seconds.toFixed(1).replace('.', ',')} dtk`;
}

function formatDurationCompact(startMs: number, endMs: number | null): string {
  if (!endMs || endMs <= startMs) return 'Berlangsung';
  const totalSec = Math.max(1, Math.round((endMs - startMs) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s} dtk`;
  return `${m}m ${s}d`;
}

function getParticipantDurationMs(p: AdminParticipantRecord): number {
  if (p.finishedAtMs && p.finishedAtMs > p.startedAtMs) {
    return p.finishedAtMs - p.startedAtMs;
  }
  return Number.MAX_SAFE_INTEGER;
}

function sortByQuizizzRank(list: AdminParticipantRecord[]): AdminParticipantRecord[] {
  return [...list].sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
    const durA = getParticipantDurationMs(a);
    const durB = getParticipantDurationMs(b);
    if (durA !== durB) return durA - durB;
    return a.startedAtMs - b.startedAtMs;
  });
}

function getOutcomeLabel(outcome: QuestionOutcome, index: number, responseTimeMs?: number | null): string {
  const speedSuffix =
    typeof responseTimeMs === 'number' && Number.isFinite(responseTimeMs)
      ? ` (${formatResponseSpeedMs(responseTimeMs)})`
      : '';
  if (outcome === 'correct') return `Soal #${index + 1}: Benar${speedSuffix}`;
  if (outcome === 'wrong') return `Soal #${index + 1}: Salah${speedSuffix}`;
  if (outcome === 'timeout') return `Soal #${index + 1}: Waktu Habis${speedSuffix}`;
  return `Soal #${index + 1}: Belum Dijawab`;
}

function resolveParticipantQuestionResult(
  p: AdminParticipantRecord,
  questionId: string
): QuestionResultDetail | null {
  if (Array.isArray(p.questionResults)) {
    const matched = p.questionResults.find((item) => item.questionId === questionId);
    if (matched) return matched;
  }
  const idx = p.questionIds.indexOf(questionId);
  if (idx === -1) return null;
  const outcome = p.questionOutcomes[idx] ?? 'pending';
  return {
    questionId,
    outcome,
    responseTimeMs: null,
    answeredAtMs: null,
  };
}

const AdminDashboardContent: React.FC = () => {
  const { adminToken, adminEmail, getFreshAdminToken, logoutAdmin } = useAdminAuth();
  const initialSettings = getCurrentSettings();

  const [activeTab, setActiveTab] = useState<AdminTab>('SCOREBOARD');
  const [participants, setParticipants] = useState<AdminParticipantRecord[]>([]);
  const [deck, setDeck] = useState<NadiaQuizDeck | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [livePolling, setLivePolling] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Filter papan skor & rincian per soal
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [selectedQuestionFilter, setSelectedQuestionFilter] = useState<string>('ALL');

  // State pengaturan waktu admin (muat langsung dari quiz_admin_settings_permanent / APP_DATA)
  const [timerRule, setTimerRule] = useState<DeckTimerRule>(() => initialSettings.timerRule);
  const [defaultTimeSec, setDefaultTimeSec] = useState<number>(() =>
    Number(initialSettings.timePerQuestion)
  );
  const [customSecInput, setCustomSecInput] = useState<string>(() =>
    String(initialSettings.timePerQuestion)
  );
  const [questionsPerStudent, setQuestionsPerStudent] = useState<number>(() =>
    Number(initialSettings.totalQuestions)
  );
  const [questionsCountInput, setQuestionsCountInput] = useState<string>(() =>
    String(initialSettings.totalQuestions)
  );
  const [settingsDirty, setSettingsDirty] = useState(false);
  const settingsDirtyRef = useRef(false);
  settingsDirtyRef.current = settingsDirty;

  const [savingSettings, setSavingSettings] = useState(false);
  const [editorSyncTick, setEditorSyncTick] = useState(0);

  const deckUpdatedAtRef = useRef<number>(0);

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setAutoReloadBlocked(settingsDirty);
    return () => setAutoReloadBlocked(false);
  }, [settingsDirty]);

  const showNotice = useCallback((msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setNotice(msg);
    setErrorMsg(null);
    toastTimerRef.current = window.setTimeout(() => setNotice(null), 4000);
  }, []);

  const showError = useCallback((msg: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setErrorMsg(msg);
    setNotice(null);
    toastTimerRef.current = window.setTimeout(() => setErrorMsg(null), 5500);
  }, []);

  const loadAllData = useCallback(
    async (silent = false) => {
      const token = (await getFreshAdminToken()) ?? adminToken;
      if (!token) return;
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const [snapshot, loadedDeck] = await Promise.all([
          fetchAdminParticipantsSnapshot(token),
          loadQuizDeck(token),
        ]);
        setParticipants(snapshot.participants);
        setDeck(loadedDeck);
        deckUpdatedAtRef.current = loadedDeck.updatedAtMs;
        if (!settingsDirtyRef.current) {
          setTimerRule(loadedDeck.timerRule);
          setDefaultTimeSec(loadedDeck.defaultTimeSec);
          setCustomSecInput(String(loadedDeck.defaultTimeSec));
          setQuestionsPerStudent(loadedDeck.questionsPerStudent);
          setQuestionsCountInput(String(loadedDeck.questionsPerStudent));
          setSettingsDirty(false);
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
          const refreshed = await getFreshAdminToken(true);
          if (refreshed && refreshed !== token) {
            try {
              const [snapshot, loadedDeck] = await Promise.all([
                fetchAdminParticipantsSnapshot(refreshed),
                loadQuizDeck(refreshed),
              ]);
              setParticipants(snapshot.participants);
              setDeck(loadedDeck);
              deckUpdatedAtRef.current = loadedDeck.updatedAtMs;
              return;
            } catch {
              logoutAdmin();
              return;
            }
          }
          logoutAdmin();
          return;
        }
        if (!silent) {
          showError(err instanceof Error ? err.message : 'Gagal memuat data admin.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminToken, getFreshAdminToken, logoutAdmin, showError]
  );

  useEffect(() => {
    void loadAllData(false);
  }, [loadAllData]);

  // Dengarkan pembaruan real-time dari Firestore (settings/quizConfig) jika Admin membuka di tab/perangkat lain
  useEffect(() => {
    const unsubscribe = subscribeCloudQuizConfig(({ deck: cloudDeck, updatedAtMs }) => {
      if (updatedAtMs <= deckUpdatedAtRef.current) return;
      setDeck(cloudDeck);
      deckUpdatedAtRef.current = updatedAtMs;
      if (!settingsDirtyRef.current) {
        setTimerRule(cloudDeck.timerRule);
        setDefaultTimeSec(cloudDeck.defaultTimeSec);
        setCustomSecInput(String(cloudDeck.defaultTimeSec));
        setQuestionsPerStudent(cloudDeck.questionsPerStudent);
        setQuestionsCountInput(String(cloudDeck.questionsPerStudent));
      }
    });
    return () => unsubscribe();
  }, []);

  // Pembaruan langsung peserta + sinkronisasi otomatis revisi soal/pengaturan dari /editor
  useEffect(() => {
    if (!adminToken || !livePolling) return;

    const pollOnce = async () => {
      try {
        const snapshot = await fetchAdminParticipantsSnapshot(adminToken);
        setParticipants(snapshot.participants);
        if (
          snapshot.deckUpdatedAtMs &&
          snapshot.deckUpdatedAtMs !== deckUpdatedAtRef.current
        ) {
          const freshDeck = await loadQuizDeck(adminToken);
          setDeck(freshDeck);
          deckUpdatedAtRef.current = freshDeck.updatedAtMs;
          if (!settingsDirtyRef.current) {
            setTimerRule(freshDeck.timerRule);
            setDefaultTimeSec(freshDeck.defaultTimeSec);
            setCustomSecInput(String(freshDeck.defaultTimeSec));
            setQuestionsPerStudent(freshDeck.questionsPerStudent);
            setQuestionsCountInput(String(freshDeck.questionsPerStudent));
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
          logoutAdmin();
        }
      }
    };

    const intervalMs =
      activeTab === 'SCOREBOARD' || activeTab === 'PER_QUESTION' ? 4000 : 8000;
    const timer = window.setInterval(() => {
      void pollOnce();
    }, intervalMs);

    const handleWake = () => {
      if (document.visibilityState === 'visible') {
        void pollOnce();
      }
    };
    window.addEventListener('focus', handleWake);
    document.addEventListener('visibilitychange', handleWake);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', handleWake);
      document.removeEventListener('visibilitychange', handleWake);
    };
  }, [adminToken, livePolling, activeTab, logoutAdmin]);

  // Saat tab Pengaturan dibuka kembali, pastikan kotak input menampilkan angka terakhir yang tersimpan
  useEffect(() => {
    if (activeTab !== 'SETTINGS' || settingsDirtyRef.current) return;
    const saved = getCurrentSettings();
    setTimerRule(saved.timerRule);
    setDefaultTimeSec(Number(saved.timePerQuestion));
    setCustomSecInput(String(saved.timePerQuestion));
    setQuestionsPerStudent(Number(saved.totalQuestions));
    setQuestionsCountInput(String(saved.totalQuestions));
  }, [activeTab]);

  const questionLookup = useMemo(() => {
    const map = new Map<string, { indexNumber: number; topic: string; questionText: string }>();
    (deck?.questions ?? []).forEach((q, idx) => {
      map.set(q.id, {
        indexNumber: idx + 1,
        topic: q.topic,
        questionText: q.questionText,
      });
    });
    return map;
  }, [deck]);

  const rankedParticipants = useMemo(
    () => sortByQuizizzRank(participants),
    [participants]
  );

  const filteredScoreboard = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rankedParticipants.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [rankedParticipants, searchQuery, statusFilter]);

  const perQuestionBreakdown = useMemo(() => {
    const deckQuestions = deck?.questions ?? [];
    const activeCount = Math.max(
      1,
      Math.min(deckQuestions.length || 1, deck?.questionsPerStudent || deckQuestions.length || 1)
    );
    const orderedIds: string[] = deckQuestions.slice(0, activeCount).map((q) => q.id);
    const seenIds = new Set(orderedIds);

    for (const p of participants) {
      for (const qid of p.questionIds) {
        if (!seenIds.has(qid)) {
          seenIds.add(qid);
          orderedIds.push(qid);
        }
      }
    }

    return orderedIds.map((qid, orderIdx) => {
      const meta = questionLookup.get(qid);

      interface QuestionParticipantEntry {
        participant: AdminParticipantRecord;
        result: QuestionResultDetail;
      }

      const correctEntries: QuestionParticipantEntry[] = [];
      const wrongEntries: QuestionParticipantEntry[] = [];
      const pendingEntries: QuestionParticipantEntry[] = [];

      for (const p of participants) {
        const res = resolveParticipantQuestionResult(p, qid);
        if (!res) continue;
        if (res.outcome === 'correct') {
          correctEntries.push({ participant: p, result: res });
        } else if (res.outcome === 'wrong' || res.outcome === 'timeout') {
          wrongEntries.push({ participant: p, result: res });
        } else {
          pendingEntries.push({ participant: p, result: res });
        }
      }

      // Peringkat jawaban benar diurutkan berdasarkan waktu tercepat (responseTimeMs),
      // lalu siapa yang menjawab lebih awal (answeredAtMs).
      correctEntries.sort((a, b) => {
        const rtA =
          typeof a.result.responseTimeMs === 'number'
            ? a.result.responseTimeMs
            : Number.MAX_SAFE_INTEGER;
        const rtB =
          typeof b.result.responseTimeMs === 'number'
            ? b.result.responseTimeMs
            : Number.MAX_SAFE_INTEGER;
        if (rtA !== rtB) return rtA - rtB;

        const atA =
          typeof a.result.answeredAtMs === 'number'
            ? a.result.answeredAtMs
            : Number.MAX_SAFE_INTEGER;
        const atB =
          typeof b.result.answeredAtMs === 'number'
            ? b.result.answeredAtMs
            : Number.MAX_SAFE_INTEGER;
        if (atA !== atB) return atA - atB;

        return a.participant.startedAtMs - b.participant.startedAtMs;
      });

      wrongEntries.sort((a, b) => {
        const atA =
          typeof a.result.answeredAtMs === 'number'
            ? a.result.answeredAtMs
            : Number.MAX_SAFE_INTEGER;
        const atB =
          typeof b.result.answeredAtMs === 'number'
            ? b.result.answeredAtMs
            : Number.MAX_SAFE_INTEGER;
        if (atA !== atB) return atA - atB;
        return a.participant.name.localeCompare(b.participant.name, 'id');
      });

      return {
        questionId: qid,
        number: orderIdx + 1,
        topic: meta?.topic ?? qid,
        questionText: meta?.questionText ?? qid,
        correctEntries,
        wrongEntries,
        pendingEntries,
      };
    });
  }, [deck, participants, questionLookup]);

  const summary = useMemo(() => {
    const total = participants.length;
    const finished = participants.filter((p) => p.status === 'FINISHED').length;
    const playing = total - finished;
    const topScore = rankedParticipants[0]?.totalScore ?? 0;
    const totalAnswered = participants.reduce((acc, p) => acc + p.answeredCount, 0);
    const totalCorrect = participants.reduce((acc, p) => acc + p.correctCount, 0);
    const classAccuracy =
      totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;
    const avgScore =
      total > 0
        ? Math.round(participants.reduce((acc, p) => acc + p.totalScore, 0) / total)
        : 0;
    return { total, finished, playing, topScore, classAccuracy, avgScore };
  }, [participants, rankedParticipants]);

  const handleExportCsv = () => {
    const header = [
      'Peringkat',
      'Nama Mahasiswi',
      'Status',
      'Skor Total',
      'Benar',
      'Dijawab',
      'Total Soal',
      'Akurasi (%)',
      'Streak Terbaik',
      'Durasi',
    ];
    const rows = rankedParticipants.map((p, idx) => [
      String(idx + 1),
      `"${p.name.replace(/"/g, '""')}"`,
      p.status === 'FINISHED' ? 'Selesai' : 'Sedang Mengerjakan',
      String(p.totalScore),
      String(p.correctCount),
      String(p.answeredCount),
      String(p.questionIds.length),
      String(p.accuracy),
      String(p.bestStreak || 0),
      formatDurationCompact(p.startedAtMs, p.finishedAtMs),
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `papan_skor_ulumul_quran_kelompok12.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showNotice('Rekap papan skor CSV berhasil diunduh.');
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const token = (await getFreshAdminToken()) ?? adminToken;
    if (!token) {
      showError('Sesi Google Admin tidak aktif. Silakan masuk ulang.');
      return;
    }

    const maxQuestions = Math.max(1, deck?.questions.length ?? getAppData().questions.length);
    const parsedTime = Number(customSecInput);
    const resolvedTimeSec =
      customSecInput.trim() !== '' && Number.isFinite(parsedTime) && parsedTime >= 0 && parsedTime <= 600
        ? Math.round(parsedTime)
        : Math.max(0, Math.min(600, Math.round(defaultTimeSec) || 0));

    const parsedCount = Number(questionsCountInput);
    const resolvedCount =
      questionsCountInput.trim() !== '' && Number.isFinite(parsedCount) && parsedCount >= 1
        ? Math.max(1, Math.min(maxQuestions, Math.round(parsedCount)))
        : Math.max(1, Math.min(maxQuestions, Math.round(questionsPerStudent) || 1));

    setDefaultTimeSec(resolvedTimeSec);
    setCustomSecInput(String(resolvedTimeSec));
    setQuestionsPerStudent(resolvedCount);
    setQuestionsCountInput(String(resolvedCount));

    const nowMs = Date.now();
    // Simpan permanen ke localStorage (quiz_admin_settings_permanent) & APP_DATA
    savePermanentAdminSettings({
      timePerQuestion: resolvedTimeSec,
      totalQuestions: resolvedCount,
      timerRule,
      savedAtMs: nowMs,
    });
    setAppData(
      {
        timePerQuestion: resolvedTimeSec,
        timerRule,
        totalQuestions: resolvedCount,
        updatedAtMs: nowMs,
      },
      { locallyModified: true, persistPermanent: true }
    );
    setDeck((prev) =>
      prev
        ? {
            ...prev,
            defaultTimeSec: resolvedTimeSec,
            timerRule,
            questionsPerStudent: resolvedCount,
            updatedAtMs: nowMs,
          }
        : prev
    );

    setSavingSettings(true);
    setErrorMsg(null);
    try {
      const updated = await updateAdminSettings(
        {
          defaultTimeSec: resolvedTimeSec,
          timerRule,
          questionsPerStudent: resolvedCount,
        },
        token
      );
      setDeck(updated);
      deckUpdatedAtRef.current = updated.updatedAtMs;
      setTimerRule(updated.timerRule);
      setDefaultTimeSec(updated.defaultTimeSec);
      setCustomSecInput(String(updated.defaultTimeSec));
      setQuestionsPerStudent(updated.questionsPerStudent);
      setQuestionsCountInput(String(updated.questionsPerStudent));
      setSettingsDirty(false);
      setEditorSyncTick((t) => t + 1);
      showNotice(
        updated.timerRule === 'PER_QUESTION'
          ? `Pengaturan berhasil disinkronkan ke semua peserta! Durasi tiap soal (${updated.questionsPerStudent} soal per mahasiswi).`
          : updated.defaultTimeSec === 0
          ? `Pengaturan berhasil disinkronkan ke semua peserta! Tanpa batas waktu (${updated.questionsPerStudent} soal per mahasiswi).`
          : `Pengaturan berhasil disinkronkan ke semua peserta! ${updated.defaultTimeSec} detik per soal (${updated.questionsPerStudent} soal per mahasiswi).`
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        const refreshed = await getFreshAdminToken(true);
        if (refreshed && refreshed !== token) {
          try {
            const retried = await updateAdminSettings(
              {
                defaultTimeSec: resolvedTimeSec,
                timerRule,
                questionsPerStudent: resolvedCount,
              },
              refreshed
            );
            setDeck(retried);
            deckUpdatedAtRef.current = retried.updatedAtMs;
            setSettingsDirty(false);
            setEditorSyncTick((t) => t + 1);
            showNotice(
              `Pengaturan berhasil disinkronkan ke semua peserta! ${retried.defaultTimeSec} detik per soal (${retried.questionsPerStudent} soal per mahasiswi).`
            );
            return;
          } catch (retryErr) {
            if (retryErr instanceof Error && retryErr.message === 'ADMIN_UNAUTHORIZED') {
              logoutAdmin();
              return;
            }
          }
        } else {
          logoutAdmin();
          return;
        }
      }
      showError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Event delegation tingkat dokumen agar tombol Simpan Pengaturan di Admin selalu merespons
  const saveSettingsRef = useRef<() => Promise<void>>(() => handleSaveSettings());
  saveSettingsRef.current = () => handleSaveSettings();

  useEffect(() => {
    const handleDelegatedSave = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const btn = target?.closest<HTMLButtonElement>('[data-admin-action="save-settings"]');
      if (!btn || btn.disabled) return;
      event.preventDefault();
      void saveSettingsRef.current();
    };
    document.addEventListener('click', handleDelegatedSave);
    return () => document.removeEventListener('click', handleDelegatedSave);
  }, []);

  const handleDeleteOne = async (participantId: string) => {
    const token = (await getFreshAdminToken()) ?? adminToken;
    if (!token) return;
    try {
      await deleteAdminParticipant(participantId, token);
      setParticipants((prev) => prev.filter((p) => p.participantId !== participantId));
      showNotice('Data peserta berhasil dihapus.');
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        logoutAdmin();
        return;
      }
      showError(err instanceof Error ? err.message : 'Gagal menghapus peserta.');
    }
  };

  const handleClearAll = async () => {
    const token = (await getFreshAdminToken()) ?? adminToken;
    if (!token) return;
    setConfirmClearOpen(false);
    try {
      await clearAdminParticipants(token);
      setParticipants([]);
      showNotice('Seluruh daftar nama dan papan skor peserta telah dibersihkan.');
    } catch (err) {
      if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
        logoutAdmin();
        return;
      }
      showError(err instanceof Error ? err.message : 'Gagal menghapus daftar peserta.');
    }
  };

  const [expandedScoreRowId, setExpandedScoreRowId] = useState<string | null>(null);

  return (
    <div
      className="relative min-h-[100dvh] w-full text-white flex flex-col overflow-x-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #0e3a5e 0%, #07223a 60%, #041524 100%)',
      }}
    >
      <MidnightWatermark opacityClass="opacity-[0.07]" />

      {/* Top Bar Admin */}
      <header
        className="relative z-20 border-b border-[#7cc4ff]/20 backdrop-blur-md sticky top-0"
        style={{ backgroundColor: 'rgba(4, 21, 36, 0.88)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#9ad2ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sampul Cover</span>
            </Link>
            <span className="text-white/25 hidden sm:inline">|</span>
            <h1 className="hidden sm:block text-sm sm:text-base font-bold text-[#f3cf73] truncate">
              Panel Admin · Kelompok 12
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/12 text-xs font-semibold text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>{adminEmail || 'alifahra467@gmail.com'}</span>
            </span>

            <button
              type="button"
              onClick={() => setActiveTab('EDITOR')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#7cc4ff]/35 bg-[#0b2d4a]/80 text-[#9ad2ff] hover:text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <PenLine className="w-4 h-4" />
              <span>Kelola Bank Soal</span>
            </button>

            <button
              type="button"
              onClick={() => void logoutAdmin()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar Admin</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6">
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

        {/* Navigasi Tab Admin */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-2xl border border-[#7cc4ff]/25 bg-[#041524]/70 p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('SCOREBOARD')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'SCOREBOARD'
                  ? 'bg-[#e5b94c] text-[#041524]'
                  : 'text-[#9ad2ff] hover:text-white'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Papan Skor</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PER_QUESTION')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'PER_QUESTION'
                  ? 'bg-[#e5b94c] text-[#041524]'
                  : 'text-[#9ad2ff] hover:text-white'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              <span>Hasil Per Soal</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PARTICIPANTS')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'PARTICIPANTS'
                  ? 'bg-[#e5b94c] text-[#041524]'
                  : 'text-[#9ad2ff] hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Daftar Peserta ({participants.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('SETTINGS')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'SETTINGS'
                  ? 'bg-[#e5b94c] text-[#041524]'
                  : 'text-[#9ad2ff] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>Pengaturan Waktu &amp; Soal</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('EDITOR')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'EDITOR'
                  ? 'bg-[#e5b94c] text-[#041524]'
                  : 'text-[#9ad2ff] hover:text-white'
              }`}
            >
              <PenLine className="w-4 h-4" />
              <span>Kelola Bank Soal</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            {(activeTab === 'SCOREBOARD' || activeTab === 'PER_QUESTION') && (
              <button
                type="button"
                onClick={() => setLivePolling((prev) => !prev)}
                className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  livePolling
                    ? 'bg-emerald-500/18 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/[0.05] border-white/15 text-white/70 hover:text-white'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${livePolling ? 'animate-pulse' : ''}`} />
                <span>{livePolling ? 'Live 4 dtk' : 'Live Dijeda'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadAllData(true)}
              disabled={refreshing}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-[#7cc4ff]/30 bg-white/[0.06] text-xs font-semibold text-[#9ad2ff] hover:text-white inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Memperbarui...' : 'Perbarui Data'}</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div
            className="rounded-[20px] border border-[#7cc4ff]/22 p-10 text-center text-sm text-[#9ad2ff]"
            style={{ backgroundColor: 'rgba(11, 45, 74, 0.72)' }}
          >
            Memuat data panel admin...
          </div>
        ) : activeTab === 'SCOREBOARD' ? (
          /* ================================================================= */
          /* TAB 1: PAPAN SKOR ALA QUIZIZZ (KHUSUS ADMIN)                      */
          /* ================================================================= */
          <div className="space-y-4">
            {/* Baris Filter, Ringkasan Kelas & Unduh CSV */}
            <section
              className="rounded-[18px] border border-[#7cc4ff]/20 px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 backdrop-blur-[12px]"
              style={{ backgroundColor: 'rgba(11, 45, 74, 0.72)' }}
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#9ad2ff] text-left">
                <span>
                  Peserta: <strong className="text-white tabular-nums">{summary.total}</strong>
                </span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>
                  Selesai:{' '}
                  <strong className="text-emerald-300 tabular-nums">{summary.finished}</strong>
                </span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>
                  Akurasi Kelas:{' '}
                  <strong className="text-[#f3cf73] tabular-nums">{summary.classAccuracy}%</strong>
                </span>
                <span aria-hidden="true" className="text-white/30">·</span>
                <span>
                  Skor Tertinggi:{' '}
                  <strong className="text-[#f3cf73] tabular-nums">{summary.topScore}</strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#9ad2ff]/70 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama mahasiswi..."
                    className="min-h-[36px] w-44 sm:w-52 rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/75 pl-8 pr-3 py-1 text-xs text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />
                </div>

                <div className="inline-flex rounded-xl border border-white/15 bg-[#041524]/60 p-0.5 gap-0.5">
                  {(
                    [
                      { key: 'ALL', label: 'Semua' },
                      { key: 'FINISHED', label: 'Selesai' },
                      { key: 'PLAYING', label: 'Aktif' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setStatusFilter(item.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                        statusFilter === item.key
                          ? 'bg-[#38a3f8] text-white'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {rankedParticipants.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl border border-[#e5b94c]/45 bg-[#e5b94c]/15 text-[#f3cf73] hover:bg-[#e5b94c]/25 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>CSV</span>
                  </button>
                )}
              </div>
            </section>

            {/* Papan Skor Persis Quizizz: Rank | Avatar + Name | [Flame + Streak-Bar + Wrong + Black] | Points | × */}
            <section
              className="rounded-[20px] border border-[#7cc4ff]/22 p-4 sm:p-6 backdrop-blur-[14px] text-left shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(11, 45, 74, 0.84) 0%, rgba(4, 21, 36, 0.9) 100%)',
              }}
            >
              {/* Header Kolom Papan Skor */}
              <div className="flex items-center gap-3 sm:gap-4 px-3.5 sm:px-4 pb-3 border-b border-white/10 text-xs sm:text-[13px] font-semibold text-white/75">
                <div className="w-9 sm:w-11 shrink-0">Rank</div>
                <div className="w-10 shrink-0" aria-hidden="true" />
                <div className="w-28 sm:w-44 md:w-52 shrink-0">Name</div>
                <div className="flex-1 hidden md:block text-center text-[11px] text-white/50">
                  Progres &amp; Streak (Klik baris untuk rincian {deck?.questionsPerStudent ?? 15} soal)
                </div>
                <div className="ml-auto flex items-center gap-3 shrink-0">
                  <span className="min-w-[64px] text-right">Points</span>
                  <span className="w-6" aria-hidden="true" />
                </div>
              </div>

              {rankedParticipants.length === 0 ? (
                <div className="py-14 text-center space-y-2">
                  <p className="text-sm font-semibold text-white/85">
                    Papan skor masih kosong.
                  </p>
                  <p className="text-xs text-[#9ad2ff]">
                    Peringkat, bar progres jawaban benar/salah, streak api, dan skor mahasiswi akan tampil di sini setelah peserta mulai bermain.
                  </p>
                </div>
              ) : filteredScoreboard.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#9ad2ff]">
                  Tidak ada peserta yang cocok dengan pencarian Anda.
                </div>
              ) : (
                <div className="space-y-2 pt-3">
                  {filteredScoreboard.map((p) => {
                    const globalRank =
                      rankedParticipants.findIndex(
                        (item) => item.participantId === p.participantId
                      ) + 1;

                    const totalQ = Math.max(1, p.questionIds.length);
                    const correctPct = Math.min(100, (p.correctCount / totalQ) * 100);
                    const wrongCount = Math.max(0, p.answeredCount - p.correctCount);
                    const wrongPct = Math.min(100 - correctPct, (wrongCount / totalQ) * 100);

                    const activeStreak = typeof p.currentStreak === 'number' ? p.currentStreak : 0;
                    const streakBarGradient =
                      activeStreak >= 7
                        ? 'bg-gradient-to-r from-[#8b5cf6] via-[#c084fc] to-[#e9d5ff]'
                        : activeStreak >= 4
                        ? 'bg-gradient-to-r from-[#2563eb] via-[#38bdf8] to-[#a5f3fc]'
                        : 'bg-gradient-to-r from-[#10b981] via-[#34d399] to-[#6ee7b7]';

                    const outcomes =
                      Array.isArray(p.questionOutcomes) &&
                      p.questionOutcomes.length === p.questionIds.length
                        ? p.questionOutcomes
                        : p.questionIds.map(() => 'pending' as QuestionOutcome);

                    const isExpanded = expandedScoreRowId === p.participantId;

                    return (
                      <div
                        key={p.participantId}
                        className="rounded-xl border border-white/12 bg-[#041524]/75 hover:bg-[#0b2d4a]/70 transition-colors overflow-hidden"
                      >
                        {/* Baris Papan Skor Persis Quizizz */}
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() =>
                            setExpandedScoreRowId(isExpanded ? null : p.participantId)
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setExpandedScoreRowId(isExpanded ? null : p.participantId);
                            }
                          }}
                          className="w-full px-3.5 sm:px-4 py-2.5 flex flex-wrap md:flex-nowrap items-center gap-3 sm:gap-4 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38a3f8]"
                        >
                          {/* Rank */}
                          <div
                            className={`w-9 sm:w-11 text-sm sm:text-base font-bold tabular-nums shrink-0 ${
                              globalRank === 1
                                ? 'text-[#f3cf73]'
                                : globalRank === 2
                                ? 'text-slate-200'
                                : globalRank === 3
                                ? 'text-amber-400'
                                : 'text-white/90'
                            }`}
                          >
                            {globalRank}
                          </div>

                          {/* Avatar Muslimah */}
                          <MuslimahAvatar
                            avatarId={p.avatarId}
                            name={p.name}
                            size="sm"
                            animated={false}
                            className="!w-10 !h-10 ring-2 ring-white/25"
                          />

                          {/* Name */}
                          <div className="w-28 sm:w-44 md:w-52 min-w-0 shrink-0">
                            <div className="text-sm sm:text-[15px] font-bold text-white truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] text-white/55 truncate">
                              {p.status === 'FINISHED' ? 'Selesai' : 'Aktif'} ·{' '}
                              <span className="tabular-nums">
                                {p.correctCount}/{p.questionIds.length} Benar ({p.accuracy}%)
                              </span>
                            </div>
                          </div>

                          {/* Bar Tengah Quizizz: [Flame + Streak Gradient Correct] + [Red Wrong] + [Black Remaining] */}
                          <div className="order-last md:order-none w-full md:w-auto md:flex-1 min-w-[180px]">
                            <div
                              className="w-full h-7 sm:h-8 rounded-lg bg-[#02050a] border border-white/10 overflow-hidden relative flex items-center"
                              title={`Benar: ${p.correctCount} | Salah/Habis Waktu: ${wrongCount} | Belum Dijawab: ${Math.max(
                                0,
                                p.questionIds.length - p.answeredCount
                              )}`}
                            >
                              {/* Bagian Benar (warna sesuai streak aktif seperti Quizizz) */}
                              {correctPct > 0 && (
                                <div
                                  className={`h-full transition-all duration-300 ${streakBarGradient}`}
                                  style={{ width: `${correctPct}%` }}
                                />
                              )}

                              {/* Bagian Salah / Waktu Habis (merah Quizizz) */}
                              {wrongPct > 0 && (
                                <div
                                  className="h-full bg-[#e63963] transition-all duration-300"
                                  style={{ width: `${wrongPct}%` }}
                                />
                              )}

                              {/* Ikon Api + Angka Streak di kiri dalam bar */}
                              <div className="absolute inset-y-0 left-2.5 flex items-center gap-1 text-xs font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)] tabular-nums pointer-events-none">
                                <Flame className="w-3.5 h-3.5 fill-current" />
                                <span>{activeStreak}</span>
                              </div>
                            </div>
                          </div>

                          {/* Points + Tombol Hapus (x) di Kanan */}
                          <div className="ml-auto flex items-center gap-3 shrink-0">
                            <span className="min-w-[64px] text-right text-sm sm:text-base font-extrabold text-white tabular-nums">
                              {p.totalScore}
                            </span>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleDeleteOne(p.participantId);
                              }}
                              className="w-6 h-6 rounded-md text-white/75 hover:text-rose-300 hover:bg-rose-500/20 flex items-center justify-center transition-colors"
                              title={`Hapus ${p.name} dari papan skor`}
                              aria-label={`Hapus ${p.name}`}
                            >
                              <X className="w-4 h-4 stroke-[2.75]" />
                            </button>
                          </div>
                        </div>

                        {/* Rincian 15 Soal Saat Baris Diklik */}
                        {isExpanded && (
                          <div className="border-t border-white/10 bg-[#020c17]/75 px-4 py-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9ad2ff]">
                              <span>
                                Rincian {p.questionIds.length} Soal · Streak Terbaik:{' '}
                                <strong className="text-[#f3cf73]">{p.bestStreak || 0}x</strong> ·
                                Durasi:{' '}
                                <strong className="text-white">
                                  {formatDurationCompact(p.startedAtMs, p.finishedAtMs)}
                                </strong>
                              </span>
                              <div className="flex items-center gap-3 text-white/70">
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2 h-2 rounded-xs bg-emerald-400 inline-block" />
                                  Benar
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2 h-2 rounded-xs bg-[#e63963] inline-block" />
                                  Salah
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <span className="w-2 h-2 rounded-xs bg-amber-400 inline-block" />
                                  Habis Waktu
                                </span>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {outcomes.map((outcome, qIdx) => {
                                const qid = p.questionIds[qIdx];
                                const detail = qid ? resolveParticipantQuestionResult(p, qid) : null;
                                let tileClass = 'bg-white/15 border-white/10 text-white/55';
                                if (outcome === 'correct') {
                                  tileClass = 'bg-emerald-400 border-emerald-300 text-[#041524]';
                                } else if (outcome === 'wrong') {
                                  tileClass = 'bg-[#e63963] border-rose-400 text-white';
                                } else if (outcome === 'timeout') {
                                  tileClass = 'bg-amber-400 border-amber-300 text-[#041524]';
                                }
                                return (
                                  <div
                                    key={`${p.participantId}_detail_${qIdx}`}
                                    title={getOutcomeLabel(outcome, qIdx, detail?.responseTimeMs)}
                                    className={`w-6 h-6 rounded-md border flex items-center justify-center text-[11px] font-extrabold tabular-nums ${tileClass}`}
                                  >
                                    {qIdx + 1}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : activeTab === 'PER_QUESTION' ? (
          /* ================================================================= */
          /* TAB 2: HASIL PER SOAL (SIAPA BENAR TERCEPAT & SIAPA SALAH)        */
          /* ================================================================= */
          <div className="space-y-5">
            <section
              className="rounded-[18px] border border-[#7cc4ff]/20 px-4 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 backdrop-blur-[12px] text-left"
              style={{ backgroundColor: 'rgba(11, 45, 74, 0.74)' }}
            >
              <div className="space-y-1">
                <h2 className="text-base sm:text-lg font-bold text-[#f3cf73] flex items-center gap-2">
                  <ListChecks className="w-5 h-5" />
                  <span>Hasil Benar &amp; Salah Setiap Pertanyaan</span>
                </h2>
                <p className="text-xs text-[#9ad2ff]">
                  Menampilkan siapa saja yang menjawab benar dan salah di tiap nomor soal. Daftar jawaban benar diurutkan otomatis dari waktu jawab paling cepat.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label
                  htmlFor="question-filter-select"
                  className="text-xs font-semibold text-[#9ad2ff]"
                >
                  Pilih Nomor Soal:
                </label>
                <select
                  id="question-filter-select"
                  value={selectedQuestionFilter}
                  onChange={(e) => setSelectedQuestionFilter(e.target.value)}
                  className="min-h-[38px] rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/85 px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                >
                  <option value="ALL">
                    Semua Soal ({perQuestionBreakdown.length} Soal)
                  </option>
                  {perQuestionBreakdown.map((item) => (
                    <option key={item.questionId} value={item.questionId}>
                      Soal #{item.number} · {item.topic}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {participants.length === 0 ? (
              <div
                className="rounded-[20px] border border-[#7cc4ff]/20 py-14 px-6 text-center space-y-2 backdrop-blur-[12px]"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.7)' }}
              >
                <p className="text-sm font-semibold text-white/85">
                  Belum ada peserta yang mengerjakan kuis.
                </p>
                <p className="text-xs text-[#9ad2ff]">
                  Begitu mahasiswi mulai menjawab soal, daftar nama yang benar (diurutkan dari tercepat) dan yang salah akan muncul di setiap nomor soal.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {perQuestionBreakdown
                  .filter(
                    (item) =>
                      selectedQuestionFilter === 'ALL' ||
                      item.questionId === selectedQuestionFilter
                  )
                  .map((item) => (
                    <article
                      key={item.questionId}
                      className="rounded-[20px] border border-[#7cc4ff]/22 p-5 sm:p-6 space-y-4 backdrop-blur-[12px] text-left shadow-[0_14px_36px_rgba(0,0,0,0.28)]"
                      style={{ backgroundColor: 'rgba(11, 45, 74, 0.78)' }}
                    >
                      {/* Kepala Soal */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-white/10 pb-4">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                            <span className="px-2.5 py-1 rounded-lg bg-[#e5b94c]/20 border border-[#e5b94c]/45 text-[#f3cf73] tabular-nums">
                              Soal #{item.number}
                            </span>
                            <span className="text-[#9ad2ff]">{item.topic}</span>
                          </div>
                          <h3 className="text-sm sm:text-base font-bold text-white leading-snug">
                            {item.questionText}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold shrink-0 tabular-nums">
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/18 border border-emerald-400/40 text-emerald-200">
                            {item.correctEntries.length} Benar
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-rose-500/18 border border-rose-400/40 text-rose-200">
                            {item.wrongEntries.length} Salah / Habis Waktu
                          </span>
                          {item.pendingEntries.length > 0 && (
                            <span className="px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-white/75">
                              {item.pendingEntries.length} Belum
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Dua Kolom: Benar (Peringkat Tercepat) & Salah/Waktu Habis */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        {/* Kolom Benar */}
                        <div className="rounded-2xl border border-emerald-400/25 bg-[#041524]/70 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Menjawab Benar (Peringkat Tercepat)</span>
                            </div>
                            <span className="text-[11px] font-bold text-emerald-200/80 tabular-nums">
                              {item.correctEntries.length} peserta
                            </span>
                          </div>

                          {item.correctEntries.length === 0 ? (
                            <p className="text-xs text-white/55 py-3">
                              Belum ada peserta yang menjawab benar pada soal ini.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {item.correctEntries.map(({ participant, result }, rankIdx) => (
                                <div
                                  key={`${item.questionId}_correct_${participant.participantId}`}
                                  className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-3 py-2 flex items-center justify-between gap-3"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-extrabold tabular-nums shrink-0 ${
                                        rankIdx === 0
                                          ? 'bg-[#e5b94c] text-[#041524]'
                                          : rankIdx === 1
                                          ? 'bg-slate-200 text-[#041524]'
                                          : rankIdx === 2
                                          ? 'bg-amber-500/85 text-[#041524]'
                                          : 'bg-white/12 text-white/85'
                                      }`}
                                    >
                                      #{rankIdx + 1}
                                    </span>

                                    <MuslimahAvatar
                                      avatarId={participant.avatarId}
                                      name={participant.name}
                                      size="sm"
                                      animated={false}
                                      className="!w-8 !h-8 ring-1 ring-white/20"
                                    />

                                    <div className="min-w-0">
                                      <div className="text-xs sm:text-sm font-bold text-white truncate">
                                        {participant.name}
                                      </div>
                                      <div className="text-[11px] text-emerald-200/75 tabular-nums">
                                        Pukul {formatTimeHmsId(result.answeredAtMs)}
                                      </div>
                                    </div>
                                  </div>

                                  <div className="px-2.5 py-1 rounded-lg bg-[#041524]/85 border border-emerald-400/35 text-xs font-extrabold text-emerald-300 inline-flex items-center gap-1 tabular-nums shrink-0">
                                    <Timer className="w-3.5 h-3.5" />
                                    <span>{formatResponseSpeedMs(result.responseTimeMs)}</span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Kolom Salah / Waktu Habis */}
                        <div className="rounded-2xl border border-rose-400/25 bg-[#041524]/70 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-extrabold uppercase tracking-wider text-rose-300 flex items-center gap-1.5">
                              <XCircle className="w-4 h-4" />
                              <span>Menjawab Salah / Waktu Habis</span>
                            </div>
                            <span className="text-[11px] font-bold text-rose-200/80 tabular-nums">
                              {item.wrongEntries.length} peserta
                            </span>
                          </div>

                          {item.wrongEntries.length === 0 ? (
                            <p className="text-xs text-white/55 py-3">
                              Belum ada peserta yang salah atau kehabisan waktu pada soal ini.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {item.wrongEntries.map(({ participant, result }) => {
                                const isTimeout = result.outcome === 'timeout';
                                return (
                                  <div
                                    key={`${item.questionId}_wrong_${participant.participantId}`}
                                    className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-3 ${
                                      isTimeout
                                        ? 'border-amber-400/25 bg-amber-500/10'
                                        : 'border-rose-400/20 bg-rose-500/10'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <MuslimahAvatar
                                        avatarId={participant.avatarId}
                                        name={participant.name}
                                        size="sm"
                                        animated={false}
                                        className="!w-8 !h-8 ring-1 ring-white/20"
                                      />
                                      <div className="min-w-0">
                                        <div className="text-xs sm:text-sm font-bold text-white truncate">
                                          {participant.name}
                                        </div>
                                        <div
                                          className={`text-[11px] font-semibold ${
                                            isTimeout ? 'text-amber-300' : 'text-rose-200/85'
                                          }`}
                                        >
                                          {isTimeout ? 'Waktu Habis' : 'Jawaban Salah'} ·{' '}
                                          <span className="tabular-nums">
                                            {formatTimeHmsId(result.answeredAtMs)}
                                          </span>
                                        </div>
                                      </div>
                                    </div>

                                    <span
                                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums shrink-0 ${
                                        isTimeout
                                          ? 'bg-[#041524]/80 border-amber-400/35 text-amber-300'
                                          : 'bg-[#041524]/80 border-rose-400/35 text-rose-200'
                                      }`}
                                    >
                                      {formatResponseSpeedMs(result.responseTimeMs)}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {item.pendingEntries.length > 0 && (
                        <div className="text-xs text-white/65 pt-1">
                          <span className="font-semibold text-[#9ad2ff]">Belum menjawab: </span>
                          {item.pendingEntries.map((e) => e.participant.name).join(', ')}
                        </div>
                      )}
                    </article>
                  ))}
              </div>
            )}
          </div>
        ) : activeTab === 'PARTICIPANTS' ? (
          /* ================================================================= */
          /* TAB 3: DAFTAR PESERTA & RINCIAN SOAL                              */
          /* ================================================================= */
          <div className="space-y-6">
            <section
              className="rounded-[22px] border border-[#7cc4ff]/25 p-5 sm:p-6 space-y-4 backdrop-blur-[12px] text-left"
              style={{ backgroundColor: 'rgba(11, 45, 74, 0.76)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-[#f3cf73]">
                    Daftar Nama Mahasiswi &amp; Rincian Soal
                  </h2>
                  <p className="text-xs text-[#9ad2ff] mt-0.5">
                    Daftar ini bersifat rahasia dan hanya ditampilkan pada halaman Admin. Semua peserta menerima pertanyaan dan urutan nomor soal yang sama.
                  </p>
                </div>

                {participants.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setConfirmClearOpen(true)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-400/40 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus Semua Daftar</span>
                  </button>
                )}
              </div>

              {participants.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <p className="text-sm font-semibold text-white/80">
                    Belum ada mahasiswi yang masuk kuis.
                  </p>
                  <p className="text-xs text-[#9ad2ff]">
                    Ketika mahasiswi mengklik &quot;Mulai Pembelajaran&quot; dan mengisi namanya, nama, avatar muslimah, paket 15 soal, dan skornya akan muncul di sini.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {participants.map((p, idx) => {
                    const firstQInfo = questionLookup.get(p.firstQuestionId);
                    const isExpanded = expandedId === p.participantId;

                    return (
                      <div
                        key={p.participantId}
                        className="rounded-2xl border border-white/12 bg-[#041524]/60 p-4 space-y-3"
                      >
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span className="text-xs font-extrabold text-white/45 tabular-nums w-6 shrink-0">
                              #{idx + 1}
                            </span>
                            <MuslimahAvatar
                              avatarId={p.avatarId}
                              name={p.name}
                              size="md"
                              animated
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm sm:text-base font-bold text-white truncate">
                                  {p.name}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                    p.status === 'FINISHED'
                                      ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200'
                                      : 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                                  }`}
                                >
                                  {p.status === 'FINISHED' ? 'Selesai' : 'Sedang Mengerjakan'}
                                </span>
                              </div>
                              <div className="text-xs text-[#9ad2ff] flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span>Masuk: {formatDateTimeId(p.startedAtMs)}</span>
                                <span>·</span>
                                <span>
                                  Soal #1:{' '}
                                  <strong className="text-[#f3cf73]">
                                    {firstQInfo
                                      ? `Bank #${firstQInfo.indexNumber} (${firstQInfo.topic})`
                                      : p.firstQuestionId}
                                  </strong>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 sm:gap-4 shrink-0">
                            <div className="text-left sm:text-right">
                              <div className="text-[11px] text-white/55">Progres &amp; Benar</div>
                              <div className="text-xs sm:text-sm font-bold text-white tabular-nums">
                                {p.correctCount}/{p.questionIds.length} Benar ({p.accuracy}%) ·{' '}
                                {p.answeredCount}/{p.questionIds.length} Dijawab
                              </div>
                            </div>

                            <div className="px-3.5 py-2 rounded-xl border border-[#e5b94c]/35 bg-[#0b2d4a]/75 text-center min-w-[82px]">
                              <div className="text-[10px] text-[#9ad2ff] uppercase font-bold">
                                Skor
                              </div>
                              <div className="text-base font-extrabold text-[#f3cf73] tabular-nums">
                                {p.totalScore}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : p.participantId)
                              }
                              className="h-9 px-3 rounded-xl border border-white/15 bg-white/[0.05] text-xs font-semibold text-[#9ad2ff] hover:text-white inline-flex items-center gap-1"
                            >
                              <span>{p.questionIds.length} Soal</span>
                              {isExpanded ? (
                                <ChevronUp className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleDeleteOne(p.participantId)}
                              className="h-9 w-9 rounded-xl border border-rose-400/30 text-rose-300 hover:bg-rose-500/20 flex items-center justify-center"
                              title="Hapus peserta ini"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="rounded-xl border border-[#7cc4ff]/20 bg-[#0b2d4a]/55 p-3.5 space-y-2">
                            <div className="text-xs font-bold text-[#f3cf73]">
                              Urutan {p.questionIds.length} Pertanyaan untuk {p.name}:
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {p.questionIds.map((qid, qPos) => {
                                const info = questionLookup.get(qid);
                                const detail = resolveParticipantQuestionResult(p, qid);
                                const outcome = detail?.outcome ?? p.questionOutcomes[qPos] ?? 'pending';
                                const outcomeLabel =
                                  outcome === 'correct'
                                    ? 'Benar'
                                    : outcome === 'wrong'
                                    ? 'Salah'
                                    : outcome === 'timeout'
                                    ? 'Habis Waktu'
                                    : 'Belum';
                                const outcomeClass =
                                  outcome === 'correct'
                                    ? 'text-emerald-300'
                                    : outcome === 'wrong'
                                    ? 'text-rose-300'
                                    : outcome === 'timeout'
                                    ? 'text-amber-300'
                                    : 'text-white/55';
                                return (
                                  <div
                                    key={`${p.participantId}_${qid}`}
                                    className="rounded-lg border border-white/10 bg-[#041524]/65 px-3 py-2 text-xs space-y-1"
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="font-bold text-[#9ad2ff] truncate">
                                        No. {qPos + 1} · {info?.topic || qid}
                                      </span>
                                      <span className={`font-extrabold tabular-nums shrink-0 ${outcomeClass}`}>
                                        {outcomeLabel}
                                        {detail?.responseTimeMs !== null && detail?.responseTimeMs !== undefined
                                          ? ` (${formatResponseSpeedMs(detail.responseTimeMs)})`
                                          : ''}
                                      </span>
                                    </div>
                                    <div className="text-white/80 line-clamp-1">
                                      {info?.questionText || qid}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : activeTab === 'SETTINGS' ? (
          /* ================================================================= */
          /* TAB 4: PENGATURAN WAKTU & JUMLAH SOAL OLEH ADMIN                  */
          /* ================================================================= */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={(e) => e.preventDefault()}
              className="lg:col-span-8 rounded-[22px] border border-[#7cc4ff]/25 p-6 sm:p-7 space-y-6 backdrop-blur-[12px] text-left"
              style={{ backgroundColor: 'rgba(11, 45, 74, 0.78)' }}
            >
              <div className="border-b border-white/10 pb-4 space-y-1">
                <h2 className="text-lg font-bold text-[#f3cf73] flex items-center gap-2">
                  <Clock className="w-5 h-5" />
                  <span>Pengaturan Waktu &amp; Jumlah Soal (Khusus Admin)</span>
                </h2>
                <p className="text-xs sm:text-sm text-[#9ad2ff]">
                  Mahasiswi tidak dapat mengubah durasi detik atau jumlah soal. Semua peserta—baik yang sedang bermain maupun yang baru masuk—akan langsung mengikuti pengaturan yang Anda simpan di sini.
                </p>
              </div>

              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]">
                  Mode Aturan Waktu
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRule('GLOBAL');
                      setSettingsDirty(true);
                    }}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      timerRule === 'GLOBAL'
                        ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                        : 'bg-white/[0.04] border-white/15 text-white/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="text-sm font-bold">Waktu Seragam Semua Soal</div>
                    <div className="text-xs text-white/65 mt-1">
                      Atur satu durasi detik yang sama untuk seluruh soal peserta.
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTimerRule('PER_QUESTION');
                      setSettingsDirty(true);
                    }}
                    className={`p-4 rounded-xl border text-left transition-colors ${
                      timerRule === 'PER_QUESTION'
                        ? 'bg-[#38a3f8]/25 border-[#7cc4ff] text-white'
                        : 'bg-white/[0.04] border-white/15 text-white/75 hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="text-sm font-bold">Sesuai Waktu Masing-masing Soal</div>
                    <div className="text-xs text-white/65 mt-1">
                      Mengikuti durasi detik yang diatur per pertanyaan di tab Kelola Bank Soal.
                    </div>
                  </button>
                </div>
              </div>

              {timerRule === 'GLOBAL' && (
                <div className="space-y-3">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]">
                    Pilih Durasi Detik Per Pertanyaan
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {ADMIN_TIME_PRESETS.map((preset) => {
                      const active = defaultTimeSec === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => {
                            setDefaultTimeSec(preset.value);
                            setCustomSecInput(String(preset.value));
                            setSettingsDirty(true);
                          }}
                          className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#e5b94c] border-[#f3cf73] text-[#041524]'
                              : 'bg-white/[0.05] border-white/15 text-white/85 hover:bg-white/[0.1]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label className="text-xs font-semibold text-[#9ad2ff]">
                      Atau isi detik sendiri (0 = Tanpa Batas):
                    </label>
                    <div className="flex items-center gap-2 rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/70 px-3.5 h-[42px] w-36">
                      <input
                        type="number"
                        min={0}
                        max={600}
                        value={customSecInput}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setCustomSecInput(raw);
                          setSettingsDirty(true);
                          const parsed = Number(raw);
                          if (raw !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600) {
                            setDefaultTimeSec(Math.round(parsed));
                          }
                        }}
                        onBlur={() => {
                          const parsed = Number(customSecInput);
                          const clamped =
                            customSecInput !== '' && Number.isFinite(parsed) && parsed >= 0 && parsed <= 600
                              ? Math.round(parsed)
                              : defaultTimeSec;
                          setDefaultTimeSec(clamped);
                          setCustomSecInput(String(clamped));
                        }}
                        className="w-full bg-transparent text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none"
                      />
                      <span className="text-xs font-semibold text-[#9ad2ff]">detik</span>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-3 border-t border-white/10 pt-5">
                <label className="block text-xs font-bold uppercase tracking-wider text-[#9ad2ff]">
                  Jumlah Pertanyaan Per Peserta (Maksimal {deck?.questions.length ?? 27} Soal)
                </label>

                <div className="flex flex-wrap gap-2">
                  {[5, 10, 15, 20, deck?.questions.length ?? 27]
                    .filter((v, i, arr) => v >= 1 && v <= (deck?.questions.length ?? 27) && arr.indexOf(v) === i)
                    .map((presetCount) => {
                      const isAll = presetCount === (deck?.questions.length ?? 27);
                      const active = questionsPerStudent === presetCount;
                      return (
                        <button
                          key={presetCount}
                          type="button"
                          onClick={() => {
                            setQuestionsPerStudent(presetCount);
                            setQuestionsCountInput(String(presetCount));
                            setSettingsDirty(true);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#38a3f8] border-[#7cc4ff] text-white'
                              : 'bg-white/[0.05] border-white/15 text-white/80 hover:bg-white/[0.1]'
                          }`}
                        >
                          {isAll ? `Semua (${presetCount} Soal)` : `${presetCount} Soal`}
                        </button>
                      );
                    })}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={deck?.questions.length ?? 27}
                    value={questionsCountInput}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setQuestionsCountInput(raw);
                      setSettingsDirty(true);
                      const maxQ = deck?.questions.length ?? 27;
                      const parsed = Number(raw);
                      if (raw !== '' && Number.isFinite(parsed) && parsed >= 1) {
                        setQuestionsPerStudent(Math.min(maxQ, Math.round(parsed)));
                      }
                    }}
                    onBlur={() => {
                      const maxQ = deck?.questions.length ?? 27;
                      const parsed = Number(questionsCountInput);
                      const clamped =
                        questionsCountInput !== '' && Number.isFinite(parsed) && parsed >= 1
                          ? Math.min(maxQ, Math.round(parsed))
                          : questionsPerStudent;
                      setQuestionsPerStudent(clamped);
                      setQuestionsCountInput(String(clamped));
                    }}
                    className="w-28 min-h-[44px] rounded-xl border border-[#7cc4ff]/30 bg-[#041524]/70 px-3.5 py-2 text-sm font-bold text-[#f3cf73] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
                  />
                  <span className="text-xs text-white/75">
                    soal berurutan yang sama untuk setiap mahasiswi (dari total {deck?.questions.length ?? 27} soal di bank).
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100">
                Pratinjau tampilan mahasiswi saat disimpan:{' '}
                <strong className="text-white">
                  {questionsPerStudent} soal
                </strong>{' '}
                ·{' '}
                <strong className="text-[#f3cf73]">
                  {timerRule === 'PER_QUESTION'
                    ? 'Durasi per nomor soal'
                    : defaultTimeSec === 0
                    ? 'Tanpa batas waktu'
                    : `${defaultTimeSec} detik per soal`}
                </strong>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  data-admin-action="save-settings"
                  disabled={savingSettings}
                  className="min-h-[48px] px-6 py-3 rounded-[14px] font-extrabold text-sm text-[#041524] inline-flex items-center gap-2 hover:brightness-105 transition-all disabled:opacity-55 cursor-pointer"
                  style={{
                    background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                  }}
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {savingSettings
                      ? 'Menyimpan...'
                      : 'Simpan Pengaturan & Terapkan'}
                  </span>
                </button>
              </div>
            </form>

            {/* Kolom Kanan: Editor Bank Soal & Keamanan Akun Admin */}
            <div className="lg:col-span-4 space-y-6">
              <aside
                className="rounded-[22px] border border-[#e5b94c]/35 p-6 space-y-4 backdrop-blur-[12px] text-left"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.78)' }}
              >
                <div className="text-xs font-bold uppercase tracking-wider text-[#f3cf73]">
                  Bank Soal &amp; Penjelasan
                </div>
                <h3 className="text-lg font-bold text-white">
                  {deck?.questions.length ?? 27} Pertanyaan Tersedia
                </h3>
                <p className="text-xs sm:text-sm text-[#9ad2ff] leading-relaxed">
                  Anda dapat menambah soal baru, mengubah teks soal, menentukan kunci jawaban, atau menulis penjelasan per pertanyaan langsung di panel Admin.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('EDITOR')}
                  className="w-full min-h-[46px] px-5 py-3 rounded-xl font-bold text-sm text-[#041524] flex items-center justify-center gap-2 hover:brightness-105 transition-all"
                  style={{
                    background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                  }}
                >
                  <PenLine className="w-4 h-4" />
                  <span>Buka Kelola Bank Soal</span>
                </button>
              </aside>

              <aside
                className="rounded-[22px] border border-[#7cc4ff]/25 p-6 space-y-3 backdrop-blur-[12px] text-left"
                style={{ backgroundColor: 'rgba(11, 45, 74, 0.78)' }}
              >
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Akses Google Admin Aktif</span>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#041524]/70 px-3.5 py-2.5 text-xs font-bold text-[#f3cf73] break-all">
                  {adminEmail || 'alifahra467@gmail.com'}
                </div>
                <p className="text-xs text-[#9ad2ff] leading-relaxed">
                  Masuk Admin tidak menggunakan kata sandi. Hanya akun Google resmi di atas yang dapat mengakses papan skor, daftar peserta, dan pengaturan kuis.
                </p>
              </aside>
            </div>
          </div>
        ) : (
          /* ================================================================= */
          /* TAB 5: KELOLA BANK SOAL, TAMBAH SOAL & PENJELASAN (KHUSUS ADMIN)  */
          /* ================================================================= */
          <QuizBankEditorPanel
            showExportCard={false}
            externalDeckSyncTick={editorSyncTick}
            onDeckSaved={(updatedDeck) => {
              setDeck(updatedDeck);
              deckUpdatedAtRef.current = updatedDeck.updatedAtMs;
              setTimerRule(updatedDeck.timerRule);
              setDefaultTimeSec(updatedDeck.defaultTimeSec);
              setCustomSecInput(String(updatedDeck.defaultTimeSec));
              setQuestionsPerStudent(updatedDeck.questionsPerStudent);
              setQuestionsCountInput(String(updatedDeck.questionsPerStudent));
              setSettingsDirty(false);
            }}
          />
        )}

        {!loading && (
          <ExportAppDataCard
            snapshot={deck ? deckToAppData(deck) : getAppData()}
            onCopied={(msg) => showNotice(msg)}
          />
        )}
      </main>

      {/* Modal Konfirmasi Hapus Semua Peserta (In-Page) */}
      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="max-w-md w-full rounded-[20px] border border-[#e5b94c]/40 p-6 space-y-4 text-left shadow-2xl"
            style={{ backgroundColor: '#07223a' }}
          >
            <h3 className="text-lg font-bold text-white">Hapus Seluruh Daftar Peserta?</h3>
            <p className="text-sm text-[#9ad2ff] leading-relaxed">
              Semua riwayat nama peserta, avatar, dan skor yang tercatat pada sesi ini akan dihapus dari daftar Admin.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleClearAll()}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold hover:bg-rose-600"
              >
                Ya, Hapus Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AdminPage: React.FC = () => {
  return (
    <AdminAuthGate
      title="Masuk Panel Admin"
      subtitle="Masuk menggunakan akun Google alifahra467@gmail.com untuk melihat papan skor nilai, daftar mahasiswi, pengaturan waktu kuis, dan bank soal."
    >
      <AdminDashboardContent />
    </AdminAuthGate>
  );
};
