import {
  createDefaultNadiaQuizDeck,
  DEFAULT_NADIA_QUESTIONS,
  sanitizeNadiaQuizDeck,
  type DeckTimerRule,
  type NadiaQuizDeck,
  type NadiaQuizQuestion,
} from './nadiaQuizData';

export const APP_DATA_STORAGE_KEY = 'ulumul_quran_quiz_v1';
export const LEGACY_QUESTIONS_STORAGE_KEY = 'quizQuestions';
export const APP_DATA_CHANGED_EVENT = 'ulumul-quran-app-data-changed';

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

function initAppData(): AppDataState {
  const defaults = createDefaultAppData();
  if (typeof window === 'undefined') {
    return defaults;
  }

  const storedV1 = safeLoad<unknown>(APP_DATA_STORAGE_KEY);
  if (storedV1 && typeof storedV1 === 'object') {
    const parsed = sanitizeAppData(storedV1);
    window.APP_DATA = parsed;
    return parsed;
  }

  const legacyQuestions = safeLoad<unknown>(LEGACY_QUESTIONS_STORAGE_KEY);
  if (Array.isArray(legacyQuestions) && legacyQuestions.length > 0) {
    const parsed = sanitizeAppData({
      ...defaults,
      questions: legacyQuestions,
      totalQuestions: Math.min(defaults.totalQuestions, legacyQuestions.length),
    });
    window.APP_DATA = parsed;
    return parsed;
  }

  window.APP_DATA = defaults;
  safeSave(APP_DATA_STORAGE_KEY, defaults);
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
  if (typeof window !== 'undefined' && window.APP_DATA) {
    APP_DATA = window.APP_DATA;
    return window.APP_DATA;
  }
  const loaded = safeLoad<unknown>(APP_DATA_STORAGE_KEY);
  if (loaded) {
    APP_DATA = sanitizeAppData(loaded);
  }
  if (typeof window !== 'undefined') {
    window.APP_DATA = APP_DATA;
  }
  return APP_DATA;
}

export function setAppData(
  patch: Partial<AppDataState>,
  options?: { locallyModified?: boolean }
): AppDataState {
  const current = getAppData();
  const merged = sanitizeAppData({
    ...current,
    ...patch,
    updatedAtMs:
      typeof patch.updatedAtMs === 'number' && Number.isFinite(patch.updatedAtMs)
        ? patch.updatedAtMs
        : Date.now(),
    locallyModified:
      options?.locallyModified !== undefined
        ? options.locallyModified
        : patch.locallyModified !== undefined
        ? patch.locallyModified
        : current.locallyModified,
  });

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
    updatedAtMs: data.updatedAtMs || Date.now(),
  });
}

export function resetAppDataToDefault(): AppDataState {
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
