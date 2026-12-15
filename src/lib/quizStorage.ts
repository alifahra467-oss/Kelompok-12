import {
  createDefaultNadiaQuizDeck,
  DEFAULT_NADIA_QUESTIONS,
  sanitizeNadiaQuizDeck,
  type DeckTimerRule,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from './nadiaQuizData';

export const QUIZ_QUESTIONS_STORAGE_KEY = 'quizQuestions';

export function loadStoredQuizQuestions(): NadiaQuizQuestion[] {
  const defaults = DEFAULT_NADIA_QUESTIONS.map((q) => ({
    ...q,
    options: [...q.options],
  }));

  if (typeof window === 'undefined') {
    return defaults;
  }

  try {
    const raw = window.localStorage.getItem(QUIZ_QUESTIONS_STORAGE_KEY);
    if (!raw) {
      try {
        window.localStorage.setItem(QUIZ_QUESTIONS_STORAGE_KEY, JSON.stringify(defaults));
      } catch {
        // Abaikan jika penyimpanan browser penuh atau dibatasi
      }
      return defaults;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return defaults;
    }
    const sanitized = sanitizeNadiaQuizDeck({ questions: parsed }).questions;
    return sanitized.length > 0 ? sanitized : defaults;
  } catch {
    return defaults;
  }
}

export function saveStoredQuizQuestions(questions: NadiaQuizQuestion[]): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(QUIZ_QUESTIONS_STORAGE_KEY, JSON.stringify(questions));
    return true;
  } catch {
    return false;
  }
}

export function resetStoredQuizQuestions(): NadiaQuizQuestion[] {
  const defaults = DEFAULT_NADIA_QUESTIONS.map((q) => ({
    ...q,
    options: [...q.options],
  }));
  saveStoredQuizQuestions(defaults);
  return defaults;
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
  const fallback = createDefaultNadiaQuizDeck();
  try {
    const res = await fetch('/api/kelompok12/public-config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as Partial<PublicQuizConfig>;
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
        deckUpdatedAtMs:
          typeof data.deckUpdatedAtMs === 'number' && Number.isFinite(data.deckUpdatedAtMs)
            ? data.deckUpdatedAtMs
            : undefined,
        appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
      };
    }
  } catch {
    // Fallback default
  }
  return {
    title: fallback.title,
    subtitle: fallback.subtitle,
    defaultTimeSec: fallback.defaultTimeSec,
    timerRule: fallback.timerRule,
    questionsPerStudent: fallback.questionsPerStudent,
    totalBankQuestions: fallback.questions.length,
  };
}

export async function registerStudentParticipant(
  name: string
): Promise<RegisteredParticipantSession> {
  const res = await fetch('/api/kelompok12/participants', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });

  const data = (await res.json()) as Partial<RegisteredParticipantSession> & { error?: string };
  if (!res.ok || !data.participantId || !data.studentToken || !Array.isArray(data.questions)) {
    throw new Error(data.error || 'Gagal mendaftarkan peserta kuis.');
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
    deckUpdatedAtMs: typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : 0,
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
  const res = await fetch('/api/kelompok12/quiz', {
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${adminToken}`,
    },
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    const fallbackDeck = createDefaultNadiaQuizDeck();
    fallbackDeck.questions = loadStoredQuizQuestions();
    return fallbackDeck;
  }
  const data = (await res.json()) as { deck?: unknown };
  if (data.deck) {
    const sanitized = sanitizeNadiaQuizDeck(data.deck);
    saveStoredQuizQuestions(sanitized.questions);
    return sanitized;
  }
  const fallbackDeck = createDefaultNadiaQuizDeck();
  fallbackDeck.questions = loadStoredQuizQuestions();
  return fallbackDeck;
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

  saveStoredQuizQuestions(payload.questions);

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
    throw new Error('Gagal menyimpan bank soal ke server.');
  }
  const data = (await res.json()) as { deck?: unknown };
  if (data.deck) {
    const saved = sanitizeNadiaQuizDeck(data.deck);
    saveStoredQuizQuestions(saved.questions);
    return { deck: saved, savedToServer: true };
  }
  return { deck: payload, savedToServer: true };
}

export async function resetQuizDeckToDefault(adminToken: string): Promise<NadiaQuizDeck> {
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
    throw new Error('Gagal mereset soal.');
  }
  const data = (await res.json()) as { deck?: unknown };
  if (data.deck) {
    const restored = sanitizeNadiaQuizDeck(data.deck);
    saveStoredQuizQuestions(restored.questions);
    return restored;
  }
  resetStoredQuizQuestions();
  return createDefaultNadiaQuizDeck();
}

export async function updateAdminSettings(
  settings: {
    defaultTimeSec: number;
    timerRule: DeckTimerRule;
    questionsPerStudent: number;
  },
  adminToken: string
): Promise<NadiaQuizDeck> {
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
    throw new Error('Gagal menyimpan pengaturan waktu admin.');
  }
  const data = (await res.json()) as { deck?: unknown };
  return data.deck ? sanitizeNadiaQuizDeck(data.deck) : createDefaultNadiaQuizDeck();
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
