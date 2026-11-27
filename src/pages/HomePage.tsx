import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const STIU_LOGO_SRC =
  '/assets/aistudio/6d10c951-fc5f-4e1d-b919-a6f0372576d5_removalai_preview__1__22e3f2ea.png';

interface GroupMember {
  index: string;
  name: string;
  nim: string;
}

const KELOMPOK_12_MEMBERS: GroupMember[] = [
  { index: '01', name: 'Alifah Rahadatul Aisyi', nim: '25011030' },
  { index: '02', name: 'Nadia Haura Hakim', nim: '25011014' },
  { index: '03', name: 'Windika', nim: '25011099' },
];

export const HomePage: React.FC = () => {
  const [logoError, setLogoError] = useState(false);

  return (
    <div className="min-h-[100dvh] w-full bg-[#F6F8F6] text-[#102A22] relative flex flex-col justify-between overflow-x-hidden">
      {/* Bingkai garis tipis editorial di sekeliling halaman */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-5 lg:inset-7 border border-[#134E3A]/14 rounded-2xl z-10"
      />

      {/* Watermark Logo STIU Darul Hikmah sebagai latar belakang halus */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 flex items-center justify-center z-[1] p-10 sm:p-16"
      >
        {!logoError ? (
          <img
            src={STIU_LOGO_SRC}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setLogoError(true)}
            className="w-[min(76vw,480px)] h-[min(76vw,480px)] object-contain opacity-[0.09] mix-blend-multiply select-none"
          />
        ) : null}
      </div>

      {/* Header minimal — satu baris bersih, tanpa kapsul atau lencana */}
      <header className="relative z-20 w-full max-w-6xl mx-auto px-7 sm:px-12 lg:px-14 pt-7 sm:pt-10 flex items-center justify-between gap-6">
        <span className="text-xs sm:text-sm font-semibold tracking-[0.14em] uppercase text-[#134E3A] whitespace-nowrap shrink-0">
          STIU Darul Hikmah
        </span>

        <Link
          to="/admin"
          className="min-h-[40px] inline-flex items-center text-xs sm:text-sm font-semibold text-[#134E3A]/80 hover:text-[#102A22] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
        >
          Admin
        </Link>
      </header>

      {/* Konten Sampul Utama */}
      <main className="relative z-20 flex-1 flex flex-col items-center justify-center px-7 sm:px-12 py-10 sm:py-14 text-center">
        <div className="w-full max-w-4xl mx-auto flex flex-col items-center">
          {/* Penanda Mata Kuliah Tanpa Pill */}
          <p className="text-xs sm:text-[13px] font-semibold tracking-[0.18em] uppercase text-[#4B6B60] mb-4 sm:mb-5">
            Presentasi Akademik · STIU Darul Hikmah
          </p>

          {/* Judul Utama Editorial */}
          <h1
            className="font-editorial text-[clamp(2.25rem,5.4vw,4.15rem)] font-extrabold leading-[1.14] tracking-[-0.01em] text-[#0E2B22]"
            style={{ textWrap: 'balance' }}
          >
            Review Materi
            <span className="block text-[#14533D] mt-1 sm:mt-1.5">
              Ulumul Qur&apos;an II
            </span>
          </h1>

          {/* Garis Pemisah Aksen Kuningan Kampus */}
          <div
            aria-hidden="true"
            className="w-20 h-[2px] bg-[#B48A2C] my-7 sm:my-8"
          />

          {/* Daftar Kelompok & Anggota — Lembar Tunggal dengan Pembagi Garis Tipis */}
          <section
            aria-label="Anggota Kelompok 12"
            className="w-full max-w-3xl bg-white/92 border border-[#134E3A]/14 rounded-2xl shadow-[0_14px_38px_rgba(16,42,34,0.06)] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#134E3A]/10 bg-[#FAFBF9] flex flex-wrap items-center justify-center sm:justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold tracking-[0.1em] uppercase text-[#134E3A]">
                Kelompok 12
              </h2>
              <span className="text-xs font-medium text-[#527065]">
                Program Studi Ilmu Al-Qur&apos;an dan Tafsir
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#134E3A]/10">
              {KELOMPOK_12_MEMBERS.map((member) => (
                <div
                  key={member.nim}
                  className="px-6 py-6 sm:py-7 flex flex-col items-center justify-center text-center transition-colors duration-150 hover:bg-[#F3F7F5]"
                >
                  <span className="text-[11px] font-bold tracking-[0.14em] text-[#B48A2C] tabular-nums mb-1.5">
                    {member.index}
                  </span>
                  <div className="text-[16px] sm:text-[17px] font-bold text-[#0E2B22] leading-snug">
                    {member.name}
                  </div>
                  <div className="mt-2 text-[13px] font-semibold text-[#4B6B60] tabular-nums">
                    NIM {member.nim}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>

      {/* Footer halus untuk keseimbangan bingkai */}
      <footer className="relative z-20 w-full max-w-6xl mx-auto px-7 sm:px-12 lg:px-14 pb-7 sm:pb-10 text-center">
        <p className="text-xs text-[#5A756B]">
          Sekolah Tinggi Ilmu Ushuluddin Darul Hikmah
        </p>
      </footer>
    </div>
  );
};
