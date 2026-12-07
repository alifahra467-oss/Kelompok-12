import {
  createDefaultNadiaQuizDeck,
  sanitizeNadiaQuizDeck,
  type NadiaQuizDeck,
} from './nadiaQuizData';

const LOCAL_STORAGE_KEY = 'kelompok12_nadia_quiz_deck_v1';

export function readLocalQuizDeck(): NadiaQuizDeck | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return sanitizeNadiaQuizDeck(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeLocalQuizDeck(deck: NadiaQuizDeck): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(deck));
  } catch {
    // Non-blocking
  }
}

export async function loadQuizDeck(): Promise<NadiaQuizDeck> {
  try {
    const res = await fetch('/api/kelompok12/quiz', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as { deck?: unknown };
      if (data.deck) {
        const clean = sanitizeNadiaQuizDeck(data.deck);
        writeLocalQuizDeck(clean);
        return clean;
      }
    }
  } catch {
    // Fall back to local cache / default
  }

  return readLocalQuizDeck() ?? createDefaultNadiaQuizDeck();
}

export async function saveQuizDeck(deck: NadiaQuizDeck): Promise<{
  deck: NadiaQuizDeck;
  savedToServer: boolean;
}> {
  const payload = sanitizeNadiaQuizDeck({
    ...deck,
    updatedAtMs: Date.now(),
  });
  writeLocalQuizDeck(payload);

  try {
    const res = await fetch('/api/kelompok12/quiz', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deck: payload }),
    });
    if (res.ok) {
      const data = (await res.json()) as { deck?: unknown };
      if (data.deck) {
        const synced = sanitizeNadiaQuizDeck(data.deck);
        writeLocalQuizDeck(synced);
        return { deck: synced, savedToServer: true };
      }
      return { deck: payload, savedToServer: true };
    }
  } catch {
    // Keep local save
  }

  return { deck: payload, savedToServer: false };
}

export async function resetQuizDeckToDefault(): Promise<NadiaQuizDeck> {
  const fallback = createDefaultNadiaQuizDeck();
  writeLocalQuizDeck(fallback);
  try {
    const res = await fetch('/api/kelompok12/quiz/reset', {
      method: 'POST',
    });
    if (res.ok) {
      const data = (await res.json()) as { deck?: unknown };
      if (data.deck) {
        const clean = sanitizeNadiaQuizDeck(data.deck);
        writeLocalQuizDeck(clean);
        return clean;
      }
    }
  } catch {
    // Non-blocking
  }
  return fallback;
}
