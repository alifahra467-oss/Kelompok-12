import React, { useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import {
  fetchServerVersionInfo,
  isAutoReloadBlocked,
  subscribeAutoReloadGuard,
} from '../lib/appVersion';

export const AppUpdateWatcher: React.FC = () => {
  const initialVersionRef = useRef<string | null>(null);
  const [updateDetected, setUpdateDetected] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [autoReloading, setAutoReloading] = useState(false);
  const [blocked, setBlocked] = useState<boolean>(() => isAutoReloadBlocked());

  useEffect(() => {
    return subscribeAutoReloadGuard(() => {
      setBlocked(isAutoReloadBlocked());
    });
  }, []);

  useEffect(() => {
    let active = true;

    const checkVersion = async () => {
      const info = await fetchServerVersionInfo();
      if (!active || !info) return;

      if (initialVersionRef.current === null) {
        initialVersionRef.current = info.appVersion;
        return;
      }

      if (info.appVersion !== initialVersionRef.current) {
        setUpdateDetected(true);
        setDismissed(false);
      }
    };

    void checkVersion();

    const intervalId = window.setInterval(() => {
      void checkVersion();
    }, 15000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  useEffect(() => {
    if (!updateDetected || blocked) {
      setAutoReloading(false);
      return;
    }

    setAutoReloading(true);
    const timer = window.setTimeout(() => {
      window.location.reload();
    }, 1200);

    return () => window.clearTimeout(timer);
  }, [updateDetected, blocked]);

  if (!updateDetected || (dismissed && blocked)) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[90] max-w-sm rounded-2xl border border-[#f3cf73]/60 bg-[#041524]/95 px-4 py-3 text-white shadow-[0_18px_45px_rgba(0,0,0,0.55)] backdrop-blur-md flex items-center gap-3"
    >
      <RefreshCw
        className={`w-4 h-4 text-[#f3cf73] shrink-0 ${autoReloading ? 'animate-spin' : ''}`}
      />
      <div className="flex-1 min-w-0 text-left">
        <div className="text-xs font-bold text-[#f3cf73]">
          {autoReloading ? 'Memperbarui ke versi web terbaru...' : 'Pembaruan web tersedia'}
        </div>
        <div className="text-[11px] text-[#9ad2ff] leading-snug">
          {autoReloading
            ? 'Halaman akan dimuat ulang otomatis.'
            : 'Ada revisi baru. Muat ulang saat Anda siap.'}
        </div>
      </div>

      {!autoReloading && (
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-3 py-1.5 rounded-lg bg-[#e5b94c] text-[#041524] text-xs font-extrabold hover:brightness-105 transition-all"
          >
            Perbarui
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
            aria-label="Tutup pemberitahuan pembaruan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
