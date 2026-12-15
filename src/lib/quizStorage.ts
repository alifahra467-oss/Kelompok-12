import {
  appDataToDeck,
  deckToAppData,
  getAppData,
  LEGACY_QUESTIONS_STORAGE_KEY,
  resetAppDataToDefault,
  safeLoad,
  safeSave,
  setAppData,
} from './appDataStore';
import {
  createDefaultNadiaQuizDeck,
  DEFAULT_NADIA_QUESTIONS,
  sanitizeNadiaQuizDeck,
  type DeckTimerRule,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from './nadiaQuizData';

export const QUIZ_QUESTIONS_STORAGE_KEY = LEGACY_QUESTIONS_STORAGE_KEY;

export function loadStoredQuizQuestions(): NadiaQuizQuestion[] {
  const defaults = DEFAULT_NADIA_QUESTIONS.map((q) => ({
    ...q,
    options: [...q.options],
  }));

  if (typeof window === 'undefined') {
    return defaults;
  }

  const appData = getAppData();
  if (Array.isArray(appData.questions) && appData.questions.length > 0) {
    return appData.questions;
  }

  const parsed = safeLoad<unknown>(QUIZ_QUESTIONS_STORAGE_KEY);
  if (Array.isArray(parsed) && parsed.length > 0) {
    const sanitized = sanitizeNadiaQuizDeck({ questions: parsed }).questions;
    if (sanitized.length > 0) return sanitized;
  }

  safeSave(QUIZ_QUESTIONS_STORAGE_KEY, defaults);
  return defaults;
}

export function saveStoredQuizQuestions(questions: NadiaQuizQuestion[]): boolean {
  if (typeof window === 'undefined') return false;
  return safeSave(QUIZ_QUESTIONS_STORAGE_KEY, questions);
}

export function resetStoredQuizQuestions(): NadiaQuizQuestion[] {
  const restored = resetAppDataToDefault();
  return restored.questions;
}

export interface PublicQuizConfig {
  title: string;
  subtitle: string;
  defaultTimeSec: number;
  timerRule: DeckTimerRule;
  questionsPerStudent: number;
  totalBankQuestions: number;
  deckUpdatedAtMs?: number;
  appVersion?: string;
}

export interface RegisteredParticipantSession {
  participantId: string;
  studentToken: string;
  name: string;
  avatarId: number;
  questions: NadiaQuizQuestion[];
  timerRule: DeckTimerRule;
  defaultTimeSec: number;
  title: string;
  subtitle: string;
  deckUpdatedAtMs?: number;
}

export interface SyncedSessionDeck {
  questions: NadiaQuizQuestion[];
  timerRule: DeckTimerRule;
  defaultTimeSec: number;
  title: string;
  subtitle: string;
  deckUpdatedAtMs: number;
}

export type QuestionOutcome = 'correct' | 'wrong' | 'timeout' | 'pending';

export interface QuestionResultDetail {
  questionId: string;
  outcome: QuestionOutcome;
  responseTimeMs: number | null;
  answeredAtMs: number | null;
}

export interface AdminParticipantRecord {
  participantId: string;
  name: string;
  avatarId: number;
  questionIds: string[];
  firstQuestionId: string;
  answeredCount: number;
  correctCount: number;
  totalScore: number;
  currentStreak: number;
  bestStreak: number;
  questionOutcomes: QuestionOutcome[];
  questionResults?: QuestionResultDetail[];
  accuracy: number;
  status: 'PLAYING' | 'FINISHED';
  startedAtMs: number;
  updatedAtMs: number;
  finishedAtMs: number | null;
}

export async function fetchPublicQuizConfig(): Promise<PublicQuizConfig> {
  const localAppData = getAppData();
  const fallback = appDataToDeck(localAppData);

  try {
    const res = await fetch('/api/kelompok12/public-config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as Partial<PublicQuizConfig>;
      const serverUpdatedAtMs =
        typeof data.deckUpdatedAtMs === 'number' && Number.isFinite(data.deckUpdatedAtMs)
          ? data.deckUpdatedAtMs
          : 0;

      // Jika di perangkat yang sama Admin menyimpan perubahan yang belum sempat tersinkron ke server
      if (localAppData.locallyModified && localAppData.updatedAtMs > serverUpdatedAtMs) {
        return {
          title: localAppData.title,
          subtitle: localAppData.subtitle,
          defaultTimeSec: Number(localAppData.timePerQuestion),
          timerRule: localAppData.timerRule,
          questionsPerStudent: Math.max(
            1,
            Math.min(localAppData.questions.length, Number(localAppData.totalQuestions))
          ),
          totalBankQuestions: localAppData.questions.length,
          deckUpdatedAtMs: localAppData.updatedAtMs,
          appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
        };
      }

      return {
        title: typeof data.title === 'string' && data.title ? data.title : fallback.title,
        subtitle:
          typeof data.subtitle === 'string' && data.subtitle ? data.subtitle : fallback.subtitle,
        defaultTimeSec:
          typeof data.defaultTimeSec === 'number' && Number.isFinite(data.defaultTimeSec)
            ? data.defaultTimeSec
            : fallback.defaultTimeSec,
        timerRule: data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
        questionsPerStudent:
          typeof data.questionsPerStudent === 'number' && data.questionsPerStudent > 0
            ? data.questionsPerStudent
            : fallback.questionsPerStudent,
        totalBankQuestions:
          typeof data.totalBankQuestions === 'number' && data.totalBankQuestions > 0
            ? data.totalBankQuestions
            : fallback.questions.length,
        deckUpdatedAtMs: serverUpdatedAtMs || undefined,
        appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
      };
    }
  } catch {
    // Fallback ke APP_DATA lokal
  }

  return {
    title: fallback.title,
    subtitle: fallback.subtitle,
    defaultTimeSec: fallback.defaultTimeSec,
    timerRule: fallback.timerRule,
    questionsPerStudent: fallback.questionsPerStudent,
    totalBankQuestions: fallback.questions.length,
    deckUpdatedAtMs: localAppData.updatedAtMs || undefined,
  };
}

export async function registerStudentParticipant(
  name: string
): Promise<RegisteredParticipantSession> {
  const localAppData = getAppData();

  const res = await fetch('/api/kelompok12/participants', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });

  const data = (await res.json()) as Partial<RegisteredParticipantSession> & { error?: string };
  if (!res.ok || !data.participantId || !data.studentToken || !Array.isArray(data.questions)) {
    throw new Error(data.error || 'Gagal mendaftarkan peserta kuis.');
  }

  const serverDeckUpdatedAtMs =
    typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : 0;

  // Pastikan perubahan lokal Admin pada browser yang sama tetap terbaca jika lebih baru dari server
  if (localAppData.locallyModified && localAppData.updatedAtMs > serverDeckUpdatedAtMs) {
    const targetTotal = Math.max(
      1,
      Math.min(localAppData.questions.length, Number(localAppData.totalQuestions) || 1)
    );
    return {
      participantId: data.participantId,
      studentToken: data.studentToken,
      name: data.name || name.trim(),
      avatarId: typeof data.avatarId === 'number' ? data.avatarId : 0,
      questions: localAppData.questions.slice(0, targetTotal),
      timerRule: localAppData.timerRule,
      defaultTimeSec: Number(localAppData.timePerQuestion),
      title: localAppData.title,
      subtitle: localAppData.subtitle,
      deckUpdatedAtMs: localAppData.updatedAtMs,
    };
  }

  return {
    participantId: data.participantId,
    studentToken: data.studentToken,
    name: data.name || name.trim(),
    avatarId: typeof data.avatarId === 'number' ? data.avatarId : 0,
    questions: data.questions,
    timerRule: data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
    defaultTimeSec: typeof data.defaultTimeSec === 'number' ? data.defaultTimeSec : 30,
    title: data.title || 'Quizizz Review Materi Ulumul Qur’an II',
    subtitle: data.subtitle || 'Kelompok 12 · STIU Darul Hikmah',
    deckUpdatedAtMs: serverDeckUpdatedAtMs,
  };
}

export async function syncSessionDeck(
  participantId: string,
  studentToken: string
): Promise<SyncedSessionDeck | null> {
  try {
    const res = await fetch(
      `/api/kelompok12/participants/${encodeURIComponent(participantId)}/sync`,
      {
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${studentToken}`,
        },
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SyncedSessionDeck>;
    if (!Array.isArray(data.questions)) return null;
    return {
      questions: data.questions,
      timerRule: data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
      defaultTimeSec: typeof data.defaultTimeSec === 'number' ? data.defaultTimeSec : 30,
      title: data.title || 'Quizizz Review Materi Ulumul Qur’an II',
      subtitle: data.subtitle || 'Kelompok 12 · STIU Darul Hikmah',
      deckUpdatedAtMs: typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : Date.now(),
    };
  } catch {
    return null;
  }
}

export async function syncStudentProgress(
  participantId: string,
  studentToken: string,
  payload: {
    answeredCount: number;
    correctCount: number;
    totalScore: number;
    currentStreak: number;
    bestStreak: number;
    questionOutcomes: QuestionOutcome[];
    questionResults: QuestionResultDetail[];
    finished: boolean;
  }
): Promise<void> {
  if (studentToken === 'local') return;
  try {
    await fetch(`/api/kelompok12/participants/${encodeURIComponent(participantId)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking sync
  }
}

export async function loadQuizDeck(adminToken: string): Promise<NadiaQuizDeck> {
  const localAppData = getAppData();

  try {
    const res = await fetch('/api/kelompok12/quiz', {
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${adminToken}`,
      },
    });
    if (res.status === 401 || res.status === 403) {
      throw new Error('ADMIN_UNAUTHORIZED');
    }
    if (res.ok) {
      const data = (await res.json()) as { deck?: unknown };
      if (data.deck) {
        const serverDeck = sanitizeNadiaQuizDeck(data.deck);

        // Jika ada perubahan lokal yang belum tersinkron (mis. setelah container restart), pulihkan ke server
        if (localAppData.locallyModified && localAppData.updatedAtMs > serverDeck.updatedAtMs) {
          const localDeck = appDataToDeck(localAppData);
          try {
            const pushed = await saveQuizDeck(localDeck, adminToken);
            return pushed.deck;
          } catch {
            return localDeck;
          }
        }

        setAppData(deckToAppData(serverDeck, false), { locallyModified: false });
        return serverDeck;
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'ADMIN_UNAUTHORIZED') {
      throw err;
    }
  }

  return appDataToDeck(localAppData);
}

export async function saveQuizDeck(
  deck: NadiaQuizDeck,
  adminToken: string
): Promise<{
  deck: NadiaQuizDeck;
  savedToServer: boolean;
}> {
  const payload = sanitizeNadiaQuizDeck({
    ...deck,
    updatedAtMs: Date.now(),
  });

  // Simpan segera ke memori global window.APP_DATA + localStorage aman (try-catch)
  setAppData(deckToAppData(payload, true), { locallyModified: true });

  const res = await fetch('/api/kelompok12/quiz', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ deck: payload }),
  });

  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Perubahan tersimpan di browser ini, tetapi gagal menyinkronkan ke server.');
  }
  const data = (await res.json()) as { deck?: unknown };
  if (data.deck) {
    const saved = sanitizeNadiaQuizDeck(data.deck);
    setAppData(deckToAppData(saved, false), { locallyModified: false });
    return { deck: saved, savedToServer: true };
  }
  setAppData(deckToAppData(payload, false), { locallyModified: false });
  return { deck: payload, savedToServer: true };
}

export async function resetQuizDeckToDefault(adminToken: string): Promise<NadiaQuizDeck> {
  const restoredLocal = resetAppDataToDefault();

  const res = await fetch('/api/kelompok12/quiz/reset', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Gagal mereset soal di server.');
  }
  const data = (await res.json()) as { deck?: unknown };
  if (data.deck) {
    const restored = sanitizeNadiaQuizDeck(data.deck);
    setAppData(deckToAppData(restored, false), { locallyModified: false });
    return restored;
  }
  return appDataToDeck(restoredLocal);
}

export async function updateAdminSettings(
  settings: {
    defaultTimeSec: number;
    timerRule: DeckTimerRule;
    questionsPerStudent: number;
  },
  adminToken: string
): Promise<NadiaQuizDeck> {
  // Perbarui APP_DATA lokal seketika agar langsung berlaku & bertahan jika server bermasalah
  setAppData(
    {
      timePerQuestion: settings.defaultTimeSec,
      timerRule: settings.timerRule,
      totalQuestions: settings.questionsPerStudent,
      updatedAtMs: Date.now(),
    },
    { locallyModified: true }
  );

  const res = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify(settings),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Pengaturan tersimpan lokal, namun gagal menyinkronkan ke server.');
  }
  const data = (await res.json()) as { deck?: unknown };
  const updatedDeck = data.deck ? sanitizeNadiaQuizDeck(data.deck) : createDefaultNadiaQuizDeck();
  setAppData(deckToAppData(updatedDeck, false), { locallyModified: false });
  return updatedDeck;
}

export async function fetchAdminParticipantsSnapshot(
  adminToken: string
): Promise<{
  participants: AdminParticipantRecord[];
  deckUpdatedAtMs: number | null;
}> {
  const res = await fetch('/api/admin/participants', {
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Gagal memuat daftar peserta.');
  }
  const data = (await res.json()) as {
    participants?: AdminParticipantRecord[];
    deckUpdatedAtMs?: number;
  };
  return {
    participants: Array.isArray(data.participants) ? data.participants : [],
    deckUpdatedAtMs: typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : null,
  };
}

export async function fetchAdminParticipants(
  adminToken: string
): Promise<AdminParticipantRecord[]> {
  const snapshot = await fetchAdminParticipantsSnapshot(adminToken);
  return snapshot.participants;
}

export async function deleteAdminParticipant(
  participantId: string,
  adminToken: string
): Promise<void> {
  const res = await fetch(`/api/admin/participants/${encodeURIComponent(participantId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Gagal menghapus data peserta.');
  }
}

export async function clearAdminParticipants(adminToken: string): Promise<void> {
  const res = await fetch('/api/admin/participants', {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Gagal membersihkan daftar peserta.');
  }
}
