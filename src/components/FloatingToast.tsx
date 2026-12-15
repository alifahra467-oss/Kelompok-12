import React from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

interface FloatingToastProps {
  type: 'success' | 'error';
  message: string;
  onClose?: () => void;
}

export const FloatingToast: React.FC<FloatingToastProps> = ({
  type,
  message,
  onClose,
}) => {
  const isSuccess = type === 'success';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[120] w-[min(92vw,560px)] pointer-events-none px-2"
    >
      <div
        className={`pointer-events-auto rounded-2xl border px-4 py-3 shadow-[0_16px_44px_rgba(0,0,0,0.55)] backdrop-blur-md flex items-center gap-3 text-left ${
          isSuccess
            ? 'border-emerald-400/75 bg-emerald-950/95 text-emerald-100'
            : 'border-rose-400/75 bg-rose-950/95 text-rose-100'
        }`}
      >
        {isSuccess ? (
          <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
        ) : (
          <AlertCircle className="w-5 h-5 text-rose-300 shrink-0" />
        )}
        <span className="flex-1 text-xs sm:text-sm font-bold leading-snug">
          {message}
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 shrink-0"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};
