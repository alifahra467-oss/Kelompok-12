import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { MidnightWatermark } from '../components/MidnightWatermark';
import { getInitialPublicQuizConfig, subscribeCloudQuizConfig } from '../lib/quizStorage';

interface GroupMember {
  name: string;
  nim: string;
}

const KELOMPOK_12_MEMBERS: GroupMember[] = [
  { name: 'Alifah Rahadatul Aisyi', nim: '25011030' },
  { name: 'Nadia Haura Hakim', nim: '25011014' },
  { name: 'Windika', nim: '25011099' },
];

export const HomePage: React.FC = () => {
  const [liveConfig, setLiveConfig] = useState(() => getInitialPublicQuizConfig());

  useEffect(() => {
    const unsubscribe = subscribeCloudQuizConfig(({ config }) => {
      setLiveConfig(config);
    });
    return () => unsubscribe();
  }, []);

  return (
    <section
      className="relative min-h-[100dvh] w-full flex flex-col items-center justify-center px-5 py-10 sm:px-8 sm:py-12 text-center text-white overflow-x-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 45%, #0e3a5e 0%, #07223a 60%, #041524 100%)',
      }}
      data-live-quiz-count={liveConfig.questionsPerStudent}
    >
      <MidnightWatermark opacityClass="opacity-[0.12]" />

      {/* Akses Khusus Admin di pojok kanan atas sampul */}
      <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20">
        <Link
          to="/admin"
          className="min-h-[38px] px-3.5 py-2 rounded-xl border border-[#7cc4ff]/25 bg-[#041524]/65 backdrop-blur-md text-xs font-semibold text-[#9ad2ff] hover:text-white hover:border-[#f3cf73]/60 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#f3cf73]" />
          <span>Akses Admin</span>
        </Link>
      </div>

      {/* Konten Utama */}
      <div className="relative z-[3] w-full max-w-[880px] mx-auto flex flex-col items-center gap-5">
        <div className="px-5 py-[0.45rem] bg-[#e5b94c]/14 border border-[#e5b94c]/45 rounded-full text-[0.82rem] font-bold tracking-[0.08em] uppercase text-[#f3cf73]">
          STIU Darul Hikmah
        </div>

        <h1
          className="font-editorial text-[clamp(2.2rem,5vw,3.8rem)] font-extrabold leading-[1.18] text-white"
          style={{ textWrap: 'balance' }}
        >
          Review Materi{' '}
          <span
            className="block bg-clip-text text-transparent"
            style={{
              backgroundImage: 'linear-gradient(135deg, #7cc4ff 0%, #e5b94c 100%)',
            }}
          >
            Ulumul Qur&apos;an II
          </span>
        </h1>

        <div
          aria-hidden="true"
          className="w-[90px] h-[4px] rounded-full"
          style={{
            background: 'linear-gradient(90deg, #38a3f8, #e5b94c)',
          }}
        />

        <div
          className="mt-2 w-full max-w-[760px] rounded-[20px] px-5 py-6 sm:px-8 sm:py-[1.6rem] border border-[#7cc4ff]/22 shadow-[0_20px_50px_rgba(0,0,0,0.35)] backdrop-blur-[14px]"
          style={{ backgroundColor: 'rgba(11, 45, 74, 0.65)' }}
        >
          <div className="text-[1.12rem] font-bold text-[#f3cf73] tracking-[0.05em] uppercase mb-[1.15rem]">
            Kelompok 12
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {KELOMPOK_12_MEMBERS.map((member) => (
              <div
                key={member.nim}
                className="bg-white/[0.06] border border-white/[0.12] rounded-[14px] px-3.5 py-4 transition-colors duration-150 hover:bg-white/[0.09] hover:border-[#7cc4ff]/35"
              >
                <div className="text-[0.98rem] font-bold text-white mb-1.5 leading-snug">
                  {member.name}
                </div>
                <span className="inline-block text-[0.82rem] font-semibold text-[#9ad2ff] bg-[#38a3f8]/18 px-2.5 py-[0.2rem] rounded-[6px] tabular-nums">
                  {member.nim}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Kolom Kotak Mulai Pembelajaran */}
        <Link
          to="/quiz"
          className="mt-3 min-h-[52px] min-w-[240px] px-8 py-3.5 rounded-[14px] font-bold text-[15.5px] tracking-wide text-[#041524] border border-[#f3cf73] inline-flex items-center justify-center shadow-[0_12px_30px_rgba(229,185,76,0.28)] hover:brightness-105 active:scale-[0.99] transition-all whitespace-nowrap shrink-0"
          style={{
            background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
          }}
        >
          Mulai Pembelajaran
        </Link>
      </div>
    </section>
  );
};
