import {
  appDataToDeck,
  clearPermanentAdminSettings,
  deckToAppData,
  getAppData,
  getCurrentSettings,
  LEGACY_QUESTIONS_STORAGE_KEY,
  loadPermanentAdminSettings,
  resetAppDataToDefault,
  safeLoad,
  safeSave,
  savePermanentAdminSettings,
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

export function getInitialPublicQuizConfig(): PublicQuizConfig {
  const localAppData = getAppData();
  const currentSettings = getCurrentSettings();
  const totalQuestions = Math.max(
    1,
    Math.min(localAppData.questions.length, Number(currentSettings.totalQuestions) || 1)
  );

  return {
    title: localAppData.title,
    subtitle: localAppData.subtitle,
    defaultTimeSec: Number(currentSettings.timePerQuestion),
    timerRule: currentSettings.timerRule,
    questionsPerStudent: totalQuestions,
    totalBankQuestions: localAppData.questions.length,
    deckUpdatedAtMs: Math.max(localAppData.updatedAtMs || 0, currentSettings.savedAtMs || 0) || undefined,
  };
}

export async function fetchPublicQuizConfig(): Promise<PublicQuizConfig> {
  const localAppData = getAppData();
  const perm = loadPermanentAdminSettings();
  const currentSettings = getCurrentSettings();
  const fallback = appDataToDeck(localAppData);

  try {
    const res = await fetch('/api/kelompok12/public-config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as Partial<PublicQuizConfig>;
      const serverUpdatedAtMs =
        typeof data.deckUpdatedAtMs === 'number' && Number.isFinite(data.deckUpdatedAtMs)
          ? data.deckUpdatedAtMs
          : 0;

      const localSavedAtMs = Math.max(
        perm?.savedAtMs ?? 0,
        localAppData.locallyModified ? localAppData.updatedAtMs || 0 : 0
      );

      // Jangan pernah timpa nilai localStorage yang sudah disimpan Admin dengan default server (updatedAtMs = 0) atau data lebih lama
      if (localSavedAtMs > 0 && localSavedAtMs > serverUpdatedAtMs) {
        const total = Math.max(
          1,
          Math.min(
            localAppData.questions.length,
            Number(perm?.totalQuestions ?? localAppData.totalQuestions) || 1
          )
        );
        return {
          title: localAppData.title,
          subtitle: localAppData.subtitle,
          defaultTimeSec: Number(perm?.timePerQuestion ?? currentSettings.timePerQuestion),
          timerRule: perm?.timerRule ?? localAppData.timerRule,
          questionsPerStudent: total,
          totalBankQuestions: localAppData.questions.length,
          deckUpdatedAtMs: localSavedAtMs,
          appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
        };
      }

      const resolvedTimeSec =
        typeof data.defaultTimeSec === 'number' && Number.isFinite(data.defaultTimeSec)
          ? data.defaultTimeSec
          : Number(currentSettings.timePerQuestion);
      const resolvedTimerRule: DeckTimerRule =
        data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL';
      const resolvedQuestionsCount =
        typeof data.questionsPerStudent === 'number' && data.questionsPerStudent > 0
          ? data.questionsPerStudent
          : Number(currentSettings.totalQuestions);

      // Jika server punya pembaruan eksplisit dari Admin (serverUpdatedAtMs > 0), selaraskan ke localStorage permanen
      if (serverUpdatedAtMs > 0 && serverUpdatedAtMs >= localSavedAtMs) {
        savePermanentAdminSettings({
          timePerQuestion: resolvedTimeSec,
          totalQuestions: resolvedQuestionsCount,
          timerRule: resolvedTimerRule,
          savedAtMs: serverUpdatedAtMs,
        });
        setAppData(
          {
            timePerQuestion: resolvedTimeSec,
            totalQuestions: resolvedQuestionsCount,
            timerRule: resolvedTimerRule,
            title: typeof data.title === 'string' && data.title ? data.title : fallback.title,
            subtitle:
              typeof data.subtitle === 'string' && data.subtitle ? data.subtitle : fallback.subtitle,
            updatedAtMs: serverUpdatedAtMs,
          },
          { locallyModified: false }
        );
      }

      return {
        title: typeof data.title === 'string' && data.title ? data.title : fallback.title,
        subtitle:
          typeof data.subtitle === 'string' && data.subtitle ? data.subtitle : fallback.subtitle,
        defaultTimeSec: resolvedTimeSec,
        timerRule: resolvedTimerRule,
        questionsPerStudent: resolvedQuestionsCount,
        totalBankQuestions:
          typeof data.totalBankQuestions === 'number' && data.totalBankQuestions > 0
            ? data.totalBankQuestions
            : fallback.questions.length,
        deckUpdatedAtMs: serverUpdatedAtMs || localSavedAtMs || undefined,
        appVersion: typeof data.appVersion === 'string' ? data.appVersion : undefined,
      };
    }
  } catch {
    // Fallback ke APP_DATA & quiz_admin_settings_permanent lokal
  }

  return getInitialPublicQuizConfig();
}

export async function registerStudentParticipant(
  name: string
): Promise<RegisteredParticipantSession> {
  const localAppData = getAppData();
  const perm = loadPermanentAdminSettings();
  const currentSettings = getCurrentSettings();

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

  const localSavedAtMs = Math.max(
    perm?.savedAtMs ?? 0,
    localAppData.locallyModified ? localAppData.updatedAtMs || 0 : 0
  );

  // Pastikan perubahan lokal Admin pada browser ini tidak tertimpa default server 30 detik
  if (localSavedAtMs > 0 && localSavedAtMs > serverDeckUpdatedAtMs) {
    const sourceQuestions =
      localAppData.locallyModified && localAppData.questions.length > 0
        ? localAppData.questions
        : data.questions;
    const targetTotal = Math.max(
      1,
      Math.min(
        sourceQuestions.length,
        Number(perm?.totalQuestions ?? localAppData.totalQuestions) || 1
      )
    );
    return {
      participantId: data.participantId,
      studentToken: data.studentToken,
      name: data.name || name.trim(),
      avatarId: typeof data.avatarId === 'number' ? data.avatarId : 0,
      questions: sourceQuestions.slice(0, targetTotal),
      timerRule: perm?.timerRule ?? localAppData.timerRule,
      defaultTimeSec: Number(perm?.timePerQuestion ?? currentSettings.timePerQuestion),
      title: localAppData.title,
      subtitle: localAppData.subtitle,
      deckUpdatedAtMs: localSavedAtMs,
    };
  }

  return {
    participantId: data.participantId,
    studentToken: data.studentToken,
    name: data.name || name.trim(),
    avatarId: typeof data.avatarId === 'number' ? data.avatarId : 0,
    questions: data.questions,
    timerRule: data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
    defaultTimeSec:
      typeof data.defaultTimeSec === 'number' && Number.isFinite(data.defaultTimeSec)
        ? Number(data.defaultTimeSec)
        : Number(currentSettings.timePerQuestion),
    title: data.title || 'Quizizz Review Materi Ulumul Qur’an II',
    subtitle: data.subtitle || 'Kelompok 12 · STIU Darul Hikmah',
    deckUpdatedAtMs: serverDeckUpdatedAtMs,
  };
}

export async function syncSessionDeck(
  participantId: string,
  studentToken: string
): Promise<SyncedSessionDeck | null> {
  const perm = loadPermanentAdminSettings();
  const currentSettings = getCurrentSettings();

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

    const serverUpdatedAtMs =
      typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : 0;

    if (perm && perm.savedAtMs > serverUpdatedAtMs) {
      const localData = getAppData();
      const targetTotal = Math.max(
        1,
        Math.min(data.questions.length, Number(perm.totalQuestions) || 1)
      );
      return {
        questions: (localData.locallyModified ? localData.questions : data.questions).slice(
          0,
          targetTotal
        ),
        timerRule: perm.timerRule,
        defaultTimeSec: Number(perm.timePerQuestion),
        title: data.title || localData.title,
        subtitle: data.subtitle || localData.subtitle,
        deckUpdatedAtMs: perm.savedAtMs,
      };
    }

    return {
      questions: data.questions,
      timerRule: data.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
      defaultTimeSec:
        typeof data.defaultTimeSec === 'number' && Number.isFinite(data.defaultTimeSec)
          ? Number(data.defaultTimeSec)
          : Number(currentSettings.timePerQuestion),
      title: data.title || 'Quizizz Review Materi Ulumul Qur’an II',
      subtitle: data.subtitle || 'Kelompok 12 · STIU Darul Hikmah',
      deckUpdatedAtMs: serverUpdatedAtMs || Date.now(),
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
  const perm = loadPermanentAdminSettings();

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
        const localSavedAtMs = Math.max(
          perm?.savedAtMs ?? 0,
          localAppData.locallyModified ? localAppData.updatedAtMs || 0 : 0
        );

        // Jika ada pengaturan/bank soal tersimpan di localStorage yang lebih baru dari server (mis. setelah server restart ke default 30 dtk)
        if (localSavedAtMs > 0 && localSavedAtMs > serverDeck.updatedAtMs) {
          const mergedQuestions =
            localAppData.locallyModified && localAppData.updatedAtMs > serverDeck.updatedAtMs
              ? localAppData.questions
              : serverDeck.questions;
          const mergedDeck = sanitizeNadiaQuizDeck({
            ...serverDeck,
            questions: mergedQuestions,
            defaultTimeSec: Number(perm?.timePerQuestion ?? localAppData.timePerQuestion),
            timerRule: perm?.timerRule ?? localAppData.timerRule,
            questionsPerStudent: Math.max(
              1,
              Math.min(
                mergedQuestions.length,
                Number(perm?.totalQuestions ?? localAppData.totalQuestions) || 1
              )
            ),
            updatedAtMs: localSavedAtMs,
          });

          try {
            const pushed = await saveQuizDeck(mergedDeck, adminToken);
            return pushed.deck;
          } catch {
            return mergedDeck;
          }
        }

        if (serverDeck.updatedAtMs > 0) {
          savePermanentAdminSettings({
            timePerQuestion: serverDeck.defaultTimeSec,
            totalQuestions: serverDeck.questionsPerStudent,
            timerRule: serverDeck.timerRule,
            savedAtMs: serverDeck.updatedAtMs,
          });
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
  const nowMs = Date.now();
  const payload = sanitizeNadiaQuizDeck({
    ...deck,
    updatedAtMs: nowMs,
  });

  // Simpan segera ke localStorage permanen, APP_DATA, & window.APP_DATA
  savePermanentAdminSettings({
    timePerQuestion: payload.defaultTimeSec,
    totalQuestions: payload.questionsPerStudent,
    timerRule: payload.timerRule,
    savedAtMs: nowMs,
  });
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
    savePermanentAdminSettings({
      timePerQuestion: saved.defaultTimeSec,
      totalQuestions: saved.questionsPerStudent,
      timerRule: saved.timerRule,
      savedAtMs: Math.max(nowMs, saved.updatedAtMs || nowMs),
    });
    setAppData(deckToAppData(saved, false), { locallyModified: false });
    return { deck: saved, savedToServer: true };
  }
  setAppData(deckToAppData(payload, false), { locallyModified: false });
  return { deck: payload, savedToServer: true };
}

export async function resetQuizDeckToDefault(adminToken: string): Promise<NadiaQuizDeck> {
  clearPermanentAdminSettings();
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
  const nowMs = Date.now();
  const safeTime = Math.max(0, Math.min(600, Math.round(Number(settings.defaultTimeSec))));
  const safeCount = Math.max(1, Math.min(500, Math.round(Number(settings.questionsPerStudent))));

  // Simpan permanen ke kunci khusus quiz_admin_settings_permanent & APP_DATA sebelum mengirim ke server
  savePermanentAdminSettings({
    timePerQuestion: safeTime,
    totalQuestions: safeCount,
    timerRule: settings.timerRule,
    savedAtMs: nowMs,
  });

  setAppData(
    {
      timePerQuestion: safeTime,
      timerRule: settings.timerRule,
      totalQuestions: safeCount,
      updatedAtMs: nowMs,
    },
    { locallyModified: true }
  );

  const res = await fetch('/api/admin/settings', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({
      defaultTimeSec: safeTime,
      timerRule: settings.timerRule,
      questionsPerStudent: safeCount,
    }),
  });
  if (res.status === 401 || res.status === 403) {
    throw new Error('ADMIN_UNAUTHORIZED');
  }
  if (!res.ok) {
    throw new Error('Pengaturan tersimpan lokal permanen, namun gagal menyinkronkan ke server.');
  }
  const data = (await res.json()) as { deck?: unknown };
  const updatedDeck = data.deck ? sanitizeNadiaQuizDeck(data.deck) : createDefaultNadiaQuizDeck();
  const syncedAtMs = Math.max(nowMs, updatedDeck.updatedAtMs || nowMs);

  // Pertahankan kunci permanen dengan timestamp terbaru agar tidak pernah tertimpa nilai default 30
  savePermanentAdminSettings({
    timePerQuestion: updatedDeck.defaultTimeSec,
    totalQuestions: updatedDeck.questionsPerStudent,
    timerRule: updatedDeck.timerRule,
    savedAtMs: syncedAtMs,
  });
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
