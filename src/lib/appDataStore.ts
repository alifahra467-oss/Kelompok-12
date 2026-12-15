import {
  createDefaultNadiaQuizDeck,
  DEFAULT_NADIA_QUESTIONS,
  sanitizeNadiaQuizDeck,
  type DeckTimerRule,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from './nadiaQuizData';

export const APP_DATA_STORAGE_KEY = 'ulumul_quran_quiz_v1';
export const ADMIN_PERMANENT_SETTINGS_KEY = 'quiz_admin_settings_permanent';
export const LEGACY_QUESTIONS_STORAGE_KEY = 'quizQuestions';
export const APP_DATA_CHANGED_EVENT = 'ulumul-quran-app-data-changed';

export interface PermanentAdminSettings {
  timePerQuestion: number;
  totalQuestions: number;
  timerRule: DeckTimerRule;
  savedAtMs: number;
}

export interface AppDataState {
  timePerQuestion: number;
  totalQuestions: number;
  questions: NadiaQuizQuestion[];
  timerRule: DeckTimerRule;
  title: string;
  subtitle: string;
  updatedAtMs: number;
  locallyModified?: boolean;
}

declare global {
  interface Window {
    APP_DATA?: AppDataState;
    QUIZ_ADMIN_SETTINGS_PERMANENT?: PermanentAdminSettings;
  }
}

export function safeSave(key: string, val: unknown): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const serialized = typeof val === 'string' ? val : JSON.stringify(val);
    window.localStorage.setItem(key, serialized);
    return true;
  } catch {
    return false;
  }
}

export function safeLoad<T = unknown>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function safeRemove(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Abaikan jika browser membatasi localStorage
  }
}

function sanitizePermanentAdminSettings(raw: unknown): PermanentAdminSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawTime = Number(obj.timePerQuestion);
  if (!Number.isFinite(rawTime) || rawTime < 0 || rawTime > 600) {
    return null;
  }

  const rawTotal = Number(obj.totalQuestions);
  const totalQuestions =
    Number.isFinite(rawTotal) && rawTotal >= 1 && rawTotal <= 500
      ? Math.round(rawTotal)
      : 15;

  const timerRule: DeckTimerRule =
    obj.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL';

  const rawSavedAt = Number(obj.savedAtMs);
  const savedAtMs =
    Number.isFinite(rawSavedAt) && rawSavedAt > 0 ? Math.round(rawSavedAt) : 1;

  return {
    timePerQuestion: Math.round(rawTime),
    totalQuestions,
    timerRule,
    savedAtMs,
  };
}

export function loadPermanentAdminSettings(): PermanentAdminSettings | null {
  if (typeof window === 'undefined') return null;

  const stored = safeLoad<unknown>(ADMIN_PERMANENT_SETTINGS_KEY);
  const parsed = sanitizePermanentAdminSettings(stored);
  if (parsed) {
    window.QUIZ_ADMIN_SETTINGS_PERMANENT = parsed;
    return parsed;
  }

  if (window.QUIZ_ADMIN_SETTINGS_PERMANENT) {
    const memParsed = sanitizePermanentAdminSettings(window.QUIZ_ADMIN_SETTINGS_PERMANENT);
    if (memParsed) return memParsed;
  }

  return null;
}

export function savePermanentAdminSettings(
  settings: Partial<PermanentAdminSettings> & { timePerQuestion: number }
): PermanentAdminSettings {
  const current = getCurrentSettings();
  const normalized: PermanentAdminSettings = {
    timePerQuestion: Math.max(0, Math.min(600, Math.round(Number(settings.timePerQuestion)))),
    totalQuestions:
      typeof settings.totalQuestions === 'number' &&
      Number.isFinite(settings.totalQuestions) &&
      settings.totalQuestions >= 1
        ? Math.min(500, Math.round(settings.totalQuestions))
        : current.totalQuestions,
    timerRule: settings.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL',
    savedAtMs:
      typeof settings.savedAtMs === 'number' &&
      Number.isFinite(settings.savedAtMs) &&
      settings.savedAtMs > 0
        ? Math.round(settings.savedAtMs)
        : Date.now(),
  };

  if (typeof window !== 'undefined') {
    window.QUIZ_ADMIN_SETTINGS_PERMANENT = normalized;
  }
  safeSave(ADMIN_PERMANENT_SETTINGS_KEY, normalized);
  return normalized;
}

export function clearPermanentAdminSettings(): void {
  if (typeof window !== 'undefined') {
    delete window.QUIZ_ADMIN_SETTINGS_PERMANENT;
  }
  safeRemove(ADMIN_PERMANENT_SETTINGS_KEY);
}

function createDefaultAppData(): AppDataState {
  const baseDeck = createDefaultNadiaQuizDeck();
  return {
    timePerQuestion: baseDeck.defaultTimeSec,
    totalQuestions: baseDeck.questionsPerStudent,
    questions: baseDeck.questions.map((q) => ({
      ...q,
      options: [...q.options],
    })),
    timerRule: baseDeck.timerRule,
    title: baseDeck.title,
    subtitle: baseDeck.subtitle,
    updatedAtMs: 0,
    locallyModified: false,
  };
}

export function sanitizeAppData(raw: unknown): AppDataState {
  const fallback = createDefaultAppData();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const rawTime =
    obj.timePerQuestion !== undefined ? obj.timePerQuestion : obj.defaultTimeSec;
  const rawTotal =
    obj.totalQuestions !== undefined ? obj.totalQuestions : obj.questionsPerStudent;

  const deck = sanitizeNadiaQuizDeck({
    title: obj.title,
    subtitle: obj.subtitle,
    defaultTimeSec: rawTime,
    timerRule: obj.timerRule,
    questionsPerStudent: rawTotal,
    questions: obj.questions,
    updatedAtMs: typeof obj.updatedAtMs === 'number' ? obj.updatedAtMs : 0,
  });

  const clampedTotal = Math.max(1, Math.min(deck.questions.length, deck.questionsPerStudent));

  return {
    timePerQuestion: deck.defaultTimeSec,
    totalQuestions: clampedTotal,
    questions: deck.questions,
    timerRule: deck.timerRule,
    title: deck.title,
    subtitle: deck.subtitle,
    updatedAtMs:
      typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
        ? obj.updatedAtMs
        : 0,
    locallyModified: Boolean(obj.locallyModified),
  };
}

function applyPermanentSettingsToAppData(
  base: AppDataState,
  perm: PermanentAdminSettings | null
): AppDataState {
  if (!perm) return base;
  const maxQ = Math.max(1, base.questions.length);
  return {
    ...base,
    timePerQuestion: Number(perm.timePerQuestion),
    totalQuestions: Math.max(1, Math.min(maxQ, Number(perm.totalQuestions))),
    timerRule: perm.timerRule,
    updatedAtMs: Math.max(base.updatedAtMs || 0, perm.savedAtMs),
    locallyModified: true,
  };
}

function initAppData(): AppDataState {
  const defaults = createDefaultAppData();
  if (typeof window === 'undefined') {
    return defaults;
  }

  // WAJIB muat data dari localStorage terlebih dahulu BEFORE inisialisasi state tampilan apa pun.
  // Jangan pernah timpa nilai localStorage dengan nilai default 30 jika data sudah ada.
  const permanentSettings = loadPermanentAdminSettings();
  const storedV1 = safeLoad<unknown>(APP_DATA_STORAGE_KEY);

  if (storedV1 && typeof storedV1 === 'object') {
    const sanitizedStored = sanitizeAppData(storedV1);
    if (
      !permanentSettings &&
      !sanitizedStored.locallyModified &&
      sanitizedStored.updatedAtMs === 0 &&
      sanitizedStored.timePerQuestion === 30
    ) {
      sanitizedStored.timePerQuestion = defaults.timePerQuestion;
      sanitizedStored.questions = sanitizedStored.questions.map((q) => ({
        ...q,
        timeLimitSec: q.timeLimitSec === 30 ? defaults.timePerQuestion : q.timeLimitSec,
      }));
    }
    const parsed = applyPermanentSettingsToAppData(sanitizedStored, permanentSettings);
    window.APP_DATA = parsed;
    return parsed;
  }

  const legacyQuestions = safeLoad<unknown>(LEGACY_QUESTIONS_STORAGE_KEY);
  if (Array.isArray(legacyQuestions) && legacyQuestions.length > 0) {
    const parsed = applyPermanentSettingsToAppData(
      sanitizeAppData({
        ...defaults,
        questions: legacyQuestions,
        totalQuestions: Math.min(defaults.totalQuestions, legacyQuestions.length),
      }),
      permanentSettings
    );
    window.APP_DATA = parsed;
    return parsed;
  }

  if (permanentSettings) {
    const withPermanent = applyPermanentSettingsToAppData(defaults, permanentSettings);
    window.APP_DATA = withPermanent;
    return withPermanent;
  }

  window.APP_DATA = defaults;
  return defaults;
}

export let APP_DATA: AppDataState = initAppData();

function broadcastAppDataChanged(next: AppDataState): void {
  if (typeof window === 'undefined') return;
  window.APP_DATA = next;
  try {
    window.dispatchEvent(new CustomEvent(APP_DATA_CHANGED_EVENT, { detail: next }));
  } catch {
    // Abaikan jika browser membatasi CustomEvent
  }
}

export function getAppData(): AppDataState {
  const permanentSettings = loadPermanentAdminSettings();

  if (typeof window !== 'undefined' && window.APP_DATA) {
    const synced = applyPermanentSettingsToAppData(window.APP_DATA, permanentSettings);
    APP_DATA = synced;
    window.APP_DATA = synced;
    return synced;
  }

  const loaded = safeLoad<unknown>(APP_DATA_STORAGE_KEY);
  if (loaded) {
    APP_DATA = applyPermanentSettingsToAppData(sanitizeAppData(loaded), permanentSettings);
  } else if (permanentSettings) {
    APP_DATA = applyPermanentSettingsToAppData(APP_DATA, permanentSettings);
  }

  if (typeof window !== 'undefined') {
    window.APP_DATA = APP_DATA;
  }
  return APP_DATA;
}

export function getCurrentSettings(): PermanentAdminSettings {
  const permanent = loadPermanentAdminSettings();
  if (permanent) {
    return permanent;
  }
  const appData = getAppData();
  return {
    timePerQuestion: Number(appData.timePerQuestion),
    totalQuestions: Number(appData.totalQuestions),
    timerRule: appData.timerRule,
    savedAtMs: appData.updatedAtMs || 0,
  };
}

export function setAppData(
  patch: Partial<AppDataState>,
  options?: { locallyModified?: boolean; persistPermanent?: boolean }
): AppDataState {
  const current = getAppData();
  const nextUpdatedAtMs =
    typeof patch.updatedAtMs === 'number' && Number.isFinite(patch.updatedAtMs)
      ? patch.updatedAtMs
      : Date.now();

  const merged = sanitizeAppData({
    ...current,
    ...patch,
    updatedAtMs: nextUpdatedAtMs,
    locallyModified:
      options?.locallyModified !== undefined
        ? options.locallyModified
        : patch.locallyModified !== undefined
        ? patch.locallyModified
        : current.locallyModified,
  });

  if (options?.persistPermanent) {
    savePermanentAdminSettings({
      timePerQuestion: merged.timePerQuestion,
      totalQuestions: merged.totalQuestions,
      timerRule: merged.timerRule,
      savedAtMs: nextUpdatedAtMs,
    });
  }

  APP_DATA = merged;
  safeSave(APP_DATA_STORAGE_KEY, merged);
  safeSave(LEGACY_QUESTIONS_STORAGE_KEY, merged.questions);
  broadcastAppDataChanged(merged);
  return merged;
}

export function deckToAppData(
  deck: NadiaQuizDeck,
  locallyModified = false
): AppDataState {
  return sanitizeAppData({
    timePerQuestion: deck.defaultTimeSec,
    totalQuestions: Math.max(1, Math.min(deck.questions.length, deck.questionsPerStudent)),
    questions: deck.questions,
    timerRule: deck.timerRule,
    title: deck.title,
    subtitle: deck.subtitle,
    updatedAtMs: deck.updatedAtMs,
    locallyModified,
  });
}

export function appDataToDeck(data: AppDataState = getAppData()): NadiaQuizDeck {
  return sanitizeNadiaQuizDeck({
    title: data.title,
    subtitle: data.subtitle,
    defaultTimeSec: data.timePerQuestion,
    timerRule: data.timerRule,
    questionsPerStudent: Math.max(1, Math.min(data.questions.length, data.totalQuestions)),
    questions: data.questions,
    updatedAtMs: data.updatedAtMs || 0,
  });
}

export function resetAppDataToDefault(): AppDataState {
  clearPermanentAdminSettings();
  const fresh = createDefaultAppData();
  fresh.questions = DEFAULT_NADIA_QUESTIONS.map((q) => ({
    ...q,
    options: [...q.options],
  }));
  fresh.updatedAtMs = Date.now();
  fresh.locallyModified = false;
  APP_DATA = fresh;
  safeSave(APP_DATA_STORAGE_KEY, fresh);
  safeSave(LEGACY_QUESTIONS_STORAGE_KEY, fresh.questions);
  broadcastAppDataChanged(fresh);
  return fresh;
}

export function applyCloudDeckToAppData(cloudDeck: NadiaQuizDeck): AppDataState {
  const current = getAppData();
  const cloudUpdatedAtMs =
    typeof cloudDeck.updatedAtMs === 'number' && Number.isFinite(cloudDeck.updatedAtMs)
      ? Math.round(cloudDeck.updatedAtMs)
      : Date.now();

  // Jika ada perubahan offline lokal yang lebih baru dan belum tersinkron, pertahankan dulu
  if (current.locallyModified && current.updatedAtMs > cloudUpdatedAtMs) {
    return current;
  }

  const next = deckToAppData(
    {
      ...cloudDeck,
      updatedAtMs: cloudUpdatedAtMs,
    },
    false
  );

  savePermanentAdminSettings({
    timePerQuestion: next.timePerQuestion,
    totalQuestions: next.totalQuestions,
    timerRule: next.timerRule,
    savedAtMs: cloudUpdatedAtMs > 0 ? cloudUpdatedAtMs : Date.now(),
  });

  APP_DATA = next;
  safeSave(APP_DATA_STORAGE_KEY, next);
  safeSave(LEGACY_QUESTIONS_STORAGE_KEY, next.questions);
  broadcastAppDataChanged(next);
  return next;
}

export function buildExportDefaultAppDataCode(data: AppDataState = getAppData()): string {
  const payload = {
    timePerQuestion: Number(data.timePerQuestion),
    totalQuestions: Number(data.totalQuestions),
    timerRule: data.timerRule,
    title: data.title,
    subtitle: data.subtitle,
    questions: data.questions.map((q) => ({
      id: q.id,
      topic: q.topic,
      questionText: q.questionText,
      options: q.options,
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      explanationMode: q.explanationMode,
      points: q.points,
      timeLimitSec: q.timeLimitSec,
    })),
  };
  return `const DEFAULT_APP_DATA = ${JSON.stringify(payload, null, 2)};`;
}
