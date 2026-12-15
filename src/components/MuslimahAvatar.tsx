import React from 'react';

export interface MuslimahAvatarTheme {
  id: number;
  label: string;
  backdropStart: string;
  backdropEnd: string;
  ringColor: string;
  hijabMain: string;
  hijabShade: string;
  hijabInner: string;
  skinTone: string;
  blushTone: string;
  accessory: 'pin' | 'glasses' | 'pearl' | 'flower';
}

export const MUSLIMAH_AVATARS: MuslimahAvatarTheme[] = [
  {
    id: 0,
    label: 'Hijab Biru Langit',
    backdropStart: '#0e3a5e',
    backdropEnd: '#041524',
    ringColor: '#7cc4ff',
    hijabMain: '#38a3f8',
    hijabShade: '#1d6fb8',
    hijabInner: '#e0f2fe',
    skinTone: '#f6d2b8',
    blushTone: '#f4a29e',
    accessory: 'pin',
  },
  {
    id: 1,
    label: 'Hijab Emas Mutiara',
    backdropStart: '#3d2f10',
    backdropEnd: '#0b2238',
    ringColor: '#f3cf73',
    hijabMain: '#e5b94c',
    hijabShade: '#b6891f',
    hijabInner: '#fef3c7',
    skinTone: '#f2c7a5',
    blushTone: '#ee9a94',
    accessory: 'pearl',
  },
  {
    id: 2,
    label: 'Hijab Dusty Rose',
    backdropStart: '#4b1d33',
    backdropEnd: '#0b2238',
    ringColor: '#fda4af',
    hijabMain: '#e06c88',
    hijabShade: '#ae3c5b',
    hijabInner: '#ffe4e6',
    skinTone: '#f7d8c0',
    blushTone: '#f49ca2',
    accessory: 'flower',
  },
  {
    id: 3,
    label: 'Hijab Zamrud Sage',
    backdropStart: '#0f3f38',
    backdropEnd: '#07223a',
    ringColor: '#6ee7b7',
    hijabMain: '#2ea889',
    hijabShade: '#1b735d',
    hijabInner: '#d1fae5',
    skinTone: '#eec09d',
    blushTone: '#eb978f',
    accessory: 'glasses',
  },
  {
    id: 4,
    label: 'Hijab Lavender Lembut',
    backdropStart: '#312357',
    backdropEnd: '#07223a',
    ringColor: '#c4b5fd',
    hijabMain: '#8b7ae6',
    hijabShade: '#5f4eb8',
    hijabInner: '#ede9fe',
    skinTone: '#f6d4bc',
    blushTone: '#f19fa1',
    accessory: 'pearl',
  },
  {
    id: 5,
    label: 'Hijab Tosca Laut',
    backdropStart: '#0d444f',
    backdropEnd: '#041524',
    ringColor: '#5eead4',
    hijabMain: '#1ea3a3',
    hijabShade: '#117070',
    hijabInner: '#ccfbf1',
    skinTone: '#e8b895',
    blushTone: '#e4918c',
    accessory: 'pin',
  },
  {
    id: 6,
    label: 'Hijab Persik Hangat',
    backdropStart: '#4c261b',
    backdropEnd: '#07223a',
    ringColor: '#fdba74',
    hijabMain: '#e88b68',
    hijabShade: '#b85b3b',
    hijabInner: '#ffedd5',
    skinTone: '#f5d0b4',
    blushTone: '#f19c97',
    accessory: 'flower',
  },
  {
    id: 7,
    label: 'Hijab Navy Klasik',
    backdropStart: '#14385c',
    backdropEnd: '#041524',
    ringColor: '#9ad2ff',
    hijabMain: '#27598a',
    hijabShade: '#16385a',
    hijabInner: '#f3cf73',
    skinTone: '#f1c6a6',
    blushTone: '#ec9a96',
    accessory: 'glasses',
  },
  {
    id: 8,
    label: 'Hijab Krim Moka',
    backdropStart: '#423121',
    backdropEnd: '#07223a',
    ringColor: '#fde68a',
    hijabMain: '#c99b72',
    hijabShade: '#966c47',
    hijabInner: '#fef9c3',
    skinTone: '#f6d5bc',
    blushTone: '#f0a19c',
    accessory: 'pearl',
  },
  {
    id: 9,
    label: 'Hijab Plum Anggun',
    backdropStart: '#431a48',
    backdropEnd: '#07223a',
    ringColor: '#f0abfc',
    hijabMain: '#b556a3',
    hijabShade: '#823173',
    hijabInner: '#fae8ff',
    skinTone: '#ebbd9a',
    blushTone: '#e8938f',
    accessory: 'pin',
  },
  {
    id: 10,
    label: 'Hijab Mint Pastel',
    backdropStart: '#14443c',
    backdropEnd: '#041524',
    ringColor: '#86efac',
    hijabMain: '#52b788',
    hijabShade: '#32825d',
    hijabInner: '#dcfce7',
    skinTone: '#f6d3b8',
    blushTone: '#f19e9a',
    accessory: 'flower',
  },
  {
    id: 11,
    label: 'Hijab Periwinkle',
    backdropStart: '#1e2f63',
    backdropEnd: '#041524',
    ringColor: '#93c5fd',
    hijabMain: '#5c7ee6',
    hijabShade: '#3955b3',
    hijabInner: '#dbeafe',
    skinTone: '#f0c4a2',
    blushTone: '#ec9793',
    accessory: 'glasses',
  },
];

export function computeMuslimahAvatarId(name: string): number {
  const clean = name.trim().toLowerCase();
  if (!clean) return 0;
  let hash = 0;
  for (let i = 0; i < clean.length; i += 1) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return hash % MUSLIMAH_AVATARS.length;
}

interface MuslimahAvatarProps {
  avatarId?: number;
  name?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
  className?: string;
}

export const MuslimahAvatar: React.FC<MuslimahAvatarProps> = ({
  avatarId,
  name = '',
  size = 'md',
  animated = true,
  className = '',
}) => {
  const resolvedIdx =
    typeof avatarId === 'number' && Number.isFinite(avatarId)
      ? Math.abs(Math.round(avatarId)) % MUSLIMAH_AVATARS.length
      : computeMuslimahAvatarId(name);
  const theme = MUSLIMAH_AVATARS[resolvedIdx];

  const sizeClass =
    size === 'sm'
      ? 'w-9 h-9'
      : size === 'md'
      ? 'w-12 h-12'
      : size === 'lg'
      ? 'w-16 h-16'
      : 'w-24 h-24';

  const gradId = `muslimah_bg_${theme.id}_${size}`;

  return (
    <div
      className={`relative inline-flex items-center justify-center rounded-full shrink-0 ${sizeClass} ${
        animated ? 'animate-avatar-float' : ''
      } ${className}`}
      title={name ? `${name} (${theme.label})` : theme.label}
    >
      <svg
        viewBox="0 0 100 100"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full rounded-full overflow-hidden shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
      >
        <defs>
          <radialGradient id={gradId} cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor={theme.backdropStart} />
            <stop offset="100%" stopColor={theme.backdropEnd} />
          </radialGradient>
        </defs>

        {/* Latar lingkaran & cincin luar */}
        <circle cx="50" cy="50" r="49" fill={`url(#${gradId})`} />
        <circle
          cx="50"
          cy="50"
          r="46.5"
          fill="none"
          stroke={theme.ringColor}
          strokeWidth="2.4"
          strokeOpacity="0.82"
        />

        {/* Siluet bahu & khimar hijab bagian luar */}
        <path
          d="M 16 96 C 17 70 30 57 50 57 C 70 57 83 70 84 96 Z"
          fill={theme.hijabShade}
        />
        {/* Lipatan khimar di dada */}
        <path
          d="M 22 96 C 24 68 35 55 50 55 C 65 55 76 68 78 96 C 67 90 58 84 50 84 C 42 84 33 90 22 96 Z"
          fill={theme.hijabMain}
        />

        {/* Tudung / Hijab kepala */}
        <path
          d="M 23 50 C 23 26 35 16 50 16 C 65 16 77 26 77 50 C 77 65 68 74 50 74 C 32 74 23 65 23 50 Z"
          fill={theme.hijabMain}
        />

        {/* Ciput / Inner hijab rapi */}
        <path
          d="M 31 44 C 31 28 40 22 50 22 C 60 22 69 28 69 44 C 66 36 59 31 50 31 C 41 31 34 36 31 44 Z"
          fill={theme.hijabInner}
        />

        {/* Wajah muslimah kartun ramah */}
        <ellipse cx="50" cy="48" rx="16.5" ry="18" fill={theme.skinTone} />

        {/* Alis & Mata berbinar */}
        <path
          d="M 39.5 42.5 Q 43 40.5 46 42.2"
          fill="none"
          stroke="#4b3224"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M 54 42.2 Q 57 40.5 60.5 42.5"
          fill="none"
          stroke="#4b3224"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="43" cy="46.5" r="2.2" fill="#2d1e17" />
        <circle cx="57" cy="46.5" r="2.2" fill="#2d1e17" />
        <circle cx="43.8" cy="45.7" r="0.7" fill="#ffffff" />
        <circle cx="57.8" cy="45.7" r="0.7" fill="#ffffff" />

        {/* Rona pipi & senyum hangat */}
        <ellipse cx="38.5" cy="51.5" rx="3" ry="1.8" fill={theme.blushTone} opacity="0.55" />
        <ellipse cx="61.5" cy="51.5" rx="3" ry="1.8" fill={theme.blushTone} opacity="0.55" />
        <path
          d="M 45.5 54.8 Q 50 58.2 54.5 54.8"
          fill="none"
          stroke="#a8554f"
          strokeWidth="1.7"
          strokeLinecap="round"
        />

        {/* Lipatan kain hijab di dagu & dada */}
        <path
          d="M 28 56 Q 42 71 50 72 Q 58 71 72 56 C 72 72 62 84 50 84 C 38 84 28 72 28 56 Z"
          fill={theme.hijabShade}
          opacity="0.72"
        />
        <path
          d="M 31 58 Q 48 73 69 62"
          fill="none"
          stroke={theme.hijabInner}
          strokeWidth="1.2"
          strokeOpacity="0.6"
          strokeLinecap="round"
        />

        {/* Aksesori khas mahasiswi muslimah */}
        {theme.accessory === 'glasses' && (
          <g fill="none" stroke="#f3cf73" strokeWidth="1.3">
            <circle cx="43" cy="46.5" r="5.2" />
            <circle cx="57" cy="46.5" r="5.2" />
            <line x1="48.2" y1="46.5" x2="51.8" y2="46.5" />
          </g>
        )}

        {theme.accessory === 'pin' && (
          <g>
            <circle cx="62" cy="70" r="2.5" fill="#f3cf73" />
            <circle cx="62" cy="70" r="1.1" fill="#ffffff" />
          </g>
        )}

        {theme.accessory === 'pearl' && (
          <g>
            <circle cx="50" cy="73" r="2.4" fill="#ffffff" />
            <circle cx="45" cy="71.5" r="1.5" fill="#f3cf73" />
            <circle cx="55" cy="71.5" r="1.5" fill="#f3cf73" />
          </g>
        )}

        {theme.accessory === 'flower' && (
          <g transform="translate(65, 34)">
            <circle cx="0" cy="-2.4" r="1.8" fill="#ffffff" />
            <circle cx="2.3" cy="-0.6" r="1.8" fill="#ffffff" />
            <circle cx="1.4" cy="2" r="1.8" fill="#ffffff" />
            <circle cx="-1.4" cy="2" r="1.8" fill="#ffffff" />
            <circle cx="-2.3" cy="-0.6" r="1.8" fill="#ffffff" />
            <circle cx="0" cy="0" r="1.4" fill="#f3cf73" />
          </g>
        )}
      </svg>
    </div>
  );
};
