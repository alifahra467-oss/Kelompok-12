import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldCheck } from 'lucide-react';
import { AdminAuthGate } from '../components/AdminAuthGate';
import { MidnightWatermark } from '../components/MidnightWatermark';
import { QuizBankEditorPanel } from '../components/QuizBankEditorPanel';
import { useAdminAuth } from '../context/AdminAuthContext';

const QuizEditorContent: React.FC = () => {
  const { adminEmail, logoutAdmin } = useAdminAuth();

  return (
    <div
      className="relative min-h-[100dvh] w-full text-white flex flex-col overflow-x-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #0e3a5e 0%, #07223a 60%, #041524 100%)',
      }}
    >
      <MidnightWatermark opacityClass="opacity-[0.07]" />

      {/* Top Bar */}
      <header
        className="relative z-20 border-b border-[#7cc4ff]/20 backdrop-blur-md sticky top-0"
        style={{ backgroundColor: 'rgba(4, 21, 36, 0.84)' }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#9ad2ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Panel Admin</span>
            </Link>
            <span className="text-white/25 hidden sm:inline">|</span>
            <h1 className="hidden sm:block text-sm sm:text-base font-bold text-white truncate">
              Kelola &amp; Edit Bank Soal (Admin)
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/12 text-xs font-semibold text-emerald-200">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>{adminEmail || 'alifahra467@gmail.com'}</span>
            </span>

            <Link
              to="/admin"
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#7cc4ff]/30 bg-[#0b2d4a]/80 text-[#9ad2ff] hover:text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-[#f3cf73]" />
              <span>Papan Skor &amp; Peserta</span>
            </Link>

            <button
              type="button"
              onClick={() => void logoutAdmin()}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-rose-400/35 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              title="Keluar Admin"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <QuizBankEditorPanel />
      </main>
    </div>
  );
};

export const QuizEditorPage: React.FC = () => {
  return (
    <AdminAuthGate
      title="Masuk Admin untuk Edit Soal"
      subtitle="Masuk menggunakan akun Google alifahra467@gmail.com untuk mengubah daftar pertanyaan, kunci jawaban, waktu tiap soal, dan penjelasan."
    >
      <QuizEditorContent />
    </AdminAuthGate>
  );
};
