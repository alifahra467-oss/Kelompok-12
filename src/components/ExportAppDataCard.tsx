import React, { useMemo, useState } from 'react';
import { Check, Code2, Copy, X } from 'lucide-react';
import {
  buildExportDefaultAppDataCode,
  getAppData,
  type AppDataState,
} from '../lib/appDataStore';

interface ExportAppDataCardProps {
  snapshot?: AppDataState | null;
  onCopied?: (msg: string) => void;
}

export const ExportAppDataCard: React.FC<ExportAppDataCardProps> = ({
  snapshot,
  onCopied,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeData = snapshot ?? getAppData();

  const exportedCode = useMemo(() => {
    if (!open) return '';
    return buildExportDefaultAppDataCode(activeData);
  }, [open, activeData]);

  const handleCopyCode = async (e: React.MouseEvent) => {
    e.preventDefault();
    const code = buildExportDefaultAppDataCode(activeData);
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      onCopied?.('Kode DEFAULT_APP_DATA berhasil disalin ke clipboard!');
      window.setTimeout(() => setCopied(false), 3000);
    } catch {
      onCopied?.('Silakan blok seluruh teks kode di bawah lalu salin (Ctrl+C).');
    }
  };

  return (
    <section
      className="relative z-10 rounded-[20px] border border-[#7cc4ff]/25 p-5 sm:p-6 space-y-4 backdrop-blur-[12px] text-left"
      style={{ backgroundColor: 'rgba(4, 21, 36, 0.78)' }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-bold text-[#f3cf73] flex items-center gap-2">
            <Code2 className="w-4 h-4 shrink-0" />
            <span>Ekspor Pengaturan &amp; Bank Soal Terbaru</span>
          </h3>
          <p className="text-xs text-[#9ad2ff] leading-relaxed">
            Salin kode <code className="text-white font-semibold">const DEFAULT_APP_DATA = ...</code> berisi waktu ({activeData.timePerQuestion} dtk), jumlah soal ({activeData.totalQuestions}), dan {activeData.questions.length} soal terbaru untuk cadangan atau pembaruan permanen.
          </p>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            setOpen((prev) => !prev);
          }}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-[#e5b94c]/55 bg-[#e5b94c]/15 text-[#f3cf73] hover:bg-[#e5b94c]/25 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Code2 className="w-4 h-4" />
          <span>{open ? 'Tutup Kode Data' : 'Ekspor Kode Data Terbaru'}</span>
        </button>
      </div>

      {open && (
        <div className="space-y-3 border-t border-white/10 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-300">
              Siap disalin ({activeData.questions.length} soal, {activeData.totalQuestions} tampil/peserta, {activeData.timePerQuestion === 0 ? 'tanpa batas' : `${activeData.timePerQuestion} detik`})
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => void handleCopyCode(e)}
                className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-emerald-500 text-[#041524] text-xs font-extrabold inline-flex items-center gap-1.5 hover:brightness-105 transition-all"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Tersalin!' : 'Salin Kode'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  setOpen(false);
                }}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-white/20 text-xs font-semibold text-white/75 hover:text-white inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>Tutup</span>
              </button>
            </div>
          </div>

          <textarea
            readOnly
            rows={12}
            value={exportedCode}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Kode DEFAULT_APP_DATA terbaru"
            className="w-full rounded-xl border border-[#7cc4ff]/30 bg-[#020c17] p-3.5 font-mono text-[11.5px] text-emerald-200 leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#38a3f8]"
          />
        </div>
      )}
    </section>
  );
};
