import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { MidnightWatermark } from './MidnightWatermark';
import { ALLOWED_ADMIN_EMAIL, useAdminAuth } from '../context/AdminAuthContext';

interface AdminAuthGateProps {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  title = 'Akses Khusus Admin',
  subtitle = 'Masuk menggunakan akun Google resmi Admin tanpa kata sandi.',
  children,
}) => {
  const {
    isAuthenticated,
    authStatusLoading,
    signingIn,
    authError,
    loginWithGoogle,
    clearAuthError,
  } = useAdminAuth();

  if (isAuthenticated) {
    return <>{children}</>;
  }

  return (
    <div
      className="relative min-h-[100dvh] w-full text-white flex flex-col overflow-x-hidden"
      style={{
        background: 'radial-gradient(circle at 50% 35%, #0e3a5e 0%, #07223a 60%, #041524 100%)',
      }}
    >
      <MidnightWatermark opacityClass="opacity-[0.08]" />

      <header
        className="relative z-20 border-b border-[#7cc4ff]/20 backdrop-blur-md"
        style={{ backgroundColor: 'rgba(4, 21, 36, 0.78)' }}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#9ad2ff] hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Sampul</span>
          </Link>

          <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#f3cf73]">
            Panel Admin · Kelompok 12
          </span>
        </div>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div
          className="w-full max-w-md rounded-[24px] border border-[#7cc4ff]/25 p-6 sm:p-8 space-y-6 shadow-[0_24px_60px_rgba(0,0,0,0.45)] backdrop-blur-[14px] text-left"
          style={{ backgroundColor: 'rgba(11, 45, 74, 0.8)' }}
        >
          {authStatusLoading ? (
            <div className="py-8 text-center text-sm text-[#9ad2ff]">
              Memeriksa sesi Google Admin...
            </div>
          ) : (
            <>
              <div className="flex items-start gap-3.5 border-b border-white/10 pb-5">
                <div className="w-12 h-12 rounded-2xl border border-[#e5b94c]/45 bg-[#e5b94c]/15 flex items-center justify-center text-[#f3cf73] shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h1 className="font-editorial text-xl sm:text-2xl font-extrabold text-white leading-tight">
                    {title}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#9ad2ff] leading-relaxed">
                    {subtitle}
                  </p>
                </div>
              </div>

              {authError && (
                <div className="rounded-xl border border-rose-400/50 bg-rose-500/18 px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-rose-200 leading-relaxed">
                  {authError}
                </div>
              )}

              <div className="rounded-xl border border-[#7cc4ff]/20 bg-[#041524]/60 px-4 py-3 text-xs text-[#9ad2ff] leading-relaxed">
                Hanya akun Google{' '}
                <strong className="text-[#f3cf73]">{ALLOWED_ADMIN_EMAIL}</strong> yang diizinkan membuka papan skor, daftar peserta, pengaturan waktu, dan editor soal.
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => {
                  clearAuthError();
                  void loginWithGoogle();
                }}
                className="w-full min-h-[50px] px-5 py-3 rounded-[14px] font-extrabold text-sm text-[#041524] flex items-center justify-center gap-3 shadow-[0_12px_28px_rgba(229,185,76,0.28)] hover:brightness-105 transition-all disabled:opacity-55"
                style={{
                  background: 'linear-gradient(135deg, #f3cf73 0%, #e5b94c 100%)',
                }}
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#041524"
                    d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.48h3.17c1.86-1.71 2.69-4.23 2.69-7.19 0-.43-.04-.85-.1-1.26z"
                  />
                  <path
                    fill="#041524"
                    d="M12.18 21.5c2.65 0 4.88-.88 6.51-2.38l-3.17-2.48c-.88.59-2 .95-3.34.95-2.56 0-4.73-1.73-5.51-4.06H3.39v2.56A9.82 9.82 0 0 0 12.18 21.5z"
                  />
                  <path
                    fill="#041524"
                    d="M6.67 13.53a5.9 5.9 0 0 1 0-3.75V7.22H3.39a9.83 9.83 0 0 0 0 8.87l3.28-2.56z"
                  />
                  <path
                    fill="#041524"
                    d="M12.18 5.72c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.05 2.78 14.83 1.8 12.18 1.8A9.82 9.82 0 0 0 3.39 7.22l3.28 2.56c.78-2.33 2.95-4.06 5.51-4.06z"
                  />
                </svg>
                <span>{signingIn ? 'Membuka Login Google...' : 'Masuk dengan Google'}</span>
              </button>
            </>
          )}
        </div>
      </main>
    </div>
  );
};
