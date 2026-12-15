import React, { useMemo } from 'react';
import { CheckCircle2, Flame, Sparkles, XCircle } from 'lucide-react';

export interface QuizReactionState {
  id: number;
  kind: 'correct' | 'wrong' | 'timeout';
  message: string;
  earnedPoints: number;
  speedBonus: number;
  streakCount: number;
}

interface ConfettiPiece {
  id: number;
  color: string;
  width: number;
  height: number;
  midX: number;
  midY: number;
  endX: number;
  endY: number;
  rot: number;
  durationSec: number;
  delaySec: number;
  isCircle: boolean;
}

const CONFETTI_COLORS = [
  '#f3cf73', // Gold bright
  '#e5b94c', // Gold accent
  '#10b981', // Emerald
  '#34d399', // Emerald soft
  '#38a3f8', // Bright sky blue
  '#7cc4ff', // Sky light
];

function createConfettiPieces(seedId: number): ConfettiPiece[] {
  const pieces: ConfettiPiece[] = [];
  const count = 42;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + ((i * 19 + seedId) % 7) * 0.08;
    const spread = 110 + ((i * 37 + seedId * 13) % 190);
    const midX = Math.round(Math.cos(angle) * spread * 0.65);
    const midY = Math.round(Math.sin(angle) * spread * 0.65 - 70);
    const endX = Math.round(Math.cos(angle) * (spread + 55));
    const endY = Math.round(midY + 210 + ((i * 23) % 110));
    const rot = ((i % 2 === 0 ? 1 : -1) * (240 + ((i * 47) % 360)));
    pieces.push({
      id: i,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      width: i % 3 === 0 ? 10 : 8,
      height: i % 3 === 0 ? 10 : 14,
      midX,
      midY,
      endX,
      endY,
      rot,
      durationSec: 1.05 + ((i % 5) * 0.12),
      delaySec: (i % 4) * 0.025,
      isCircle: i % 4 === 0,
    });
  }
  return pieces;
}

interface QuizFeedbackEffectsProps {
  reaction: QuizReactionState | null;
  onDismiss: () => void;
}

export const QuizFeedbackEffects: React.FC<QuizFeedbackEffectsProps> = ({
  reaction,
  onDismiss,
}) => {
  const confettiPieces = useMemo(() => {
    if (!reaction || reaction.kind !== 'correct') return [];
    return createConfettiPieces(reaction.id);
  }, [reaction]);

  if (!reaction) return null;

  const isCorrect = reaction.kind === 'correct';

  return (
    <div
      className="fixed inset-0 z-[110] pointer-events-none flex items-center justify-center p-4"
      aria-live="polite"
    >
      {/* Ledakan Confetti Murni CSS/JS untuk Jawaban Benar */}
      {isCorrect && (
        <div
          key={`confetti-${reaction.id}`}
          aria-hidden="true"
          className="fixed inset-0 overflow-hidden pointer-events-none"
        >
          {confettiPieces.map((p) => (
            <span
              key={p.id}
              className="animate-quiz-confetti fixed top-[46%] left-1/2 block shadow-sm"
              style={
                {
                  width: `${p.width}px`,
                  height: `${p.height}px`,
                  backgroundColor: p.color,
                  borderRadius: p.isCircle ? '9999px' : '2px',
                  '--cx-mid': `${p.midX}px`,
                  '--cy-mid': `${p.midY}px`,
                  '--cx-end': `${p.endX}px`,
                  '--cy-end': `${p.endY}px`,
                  '--c-rot': `${p.rot}deg`,
                  '--c-dur': `${p.durationSec}s`,
                  '--c-delay': `${p.delaySec}s`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Popup Reaksi Singkat Quizizz di Tengah Layar (1,5 detik atau klik untuk tutup) */}
      <button
        key={`popup-${reaction.id}`}
        type="button"
        onClick={onDismiss}
        className={`pointer-events-auto animate-quiz-reaction-pop max-w-md w-full rounded-[22px] border-2 px-6 py-4 shadow-[0_24px_60px_rgba(0,0,0,0.65)] backdrop-blur-md flex items-center gap-4 text-left cursor-pointer ${
          isCorrect
            ? 'border-emerald-300/85 bg-[#052e27]/95 text-emerald-50'
            : 'border-rose-400/85 bg-[#350d1b]/95 text-rose-50'
        }`}
        title="Klik untuk menutup"
      >
        <div
          className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 border ${
            isCorrect
              ? 'bg-emerald-400/20 border-emerald-300/60 text-emerald-300'
              : 'bg-rose-500/20 border-rose-300/60 text-rose-300'
          }`}
        >
          {isCorrect ? (
            <CheckCircle2 className="w-7 h-7" />
          ) : (
            <XCircle className="w-7 h-7" />
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <div className="text-base sm:text-lg font-extrabold leading-snug text-white">
            {reaction.message}
          </div>

          {isCorrect ? (
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#f3cf73] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>+{reaction.earnedPoints} Poin</span>
              </span>
              {reaction.speedBonus > 0 && (
                <span className="text-emerald-300">
                  (termasuk +{reaction.speedBonus} Bonus Cepat)
                </span>
              )}
              {reaction.streakCount >= 2 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <Flame className="w-3.5 h-3.5 fill-current" />
                  <span>Streak {reaction.streakCount}x</span>
                </span>
              )}
            </div>
          ) : (
            <div className="text-xs font-semibold text-rose-200/90">
              {reaction.kind === 'timeout'
                ? 'Waktu habis · Streak kembali ke 0'
                : 'Jawaban benar ditandai hijau · Streak kembali ke 0'}
            </div>
          )}
        </div>
      </button>
    </div>
  );
};
