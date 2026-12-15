export interface ServerVersionInfo {
  appVersion: string;
  deckUpdatedAtMs: number;
  serverTimeMs: number;
}

let autoReloadBlocked = false;
const listeners = new Set<() => void>();

export function setAutoReloadBlocked(blocked: boolean): void {
  if (autoReloadBlocked === blocked) return;
  autoReloadBlocked = blocked;
  listeners.forEach((fn) => fn());
}

export function isAutoReloadBlocked(): boolean {
  return autoReloadBlocked;
}

export function subscribeAutoReloadGuard(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function fetchServerVersionInfo(): Promise<ServerVersionInfo | null> {
  try {
    const res = await fetch('/api/version', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<ServerVersionInfo>;
    if (typeof data.appVersion !== 'string' || !data.appVersion) return null;
    return {
      appVersion: data.appVersion,
      deckUpdatedAtMs: typeof data.deckUpdatedAtMs === 'number' ? data.deckUpdatedAtMs : 0,
      serverTimeMs: typeof data.serverTimeMs === 'number' ? data.serverTimeMs : Date.now(),
    };
  } catch {
    return null;
  }
}
