import React from 'react';
import { Clock, RefreshCw, ShieldCheck, Wrench } from 'lucide-react';
import { APP_VERSION, MaintenanceState } from '../game/changelog';

interface MaintenanceScreenProps {
  maintenance: MaintenanceState;
  isChecking: boolean;
  lastCheckedAt: string | null;
  lastStatusText?: string | null;
  onRetry: () => void;
}

export const MaintenanceScreen: React.FC<MaintenanceScreenProps> = ({
  maintenance,
  isChecking,
  lastCheckedAt,
  lastStatusText,
  onRetry,
}) => {
  const title = maintenance.title?.trim() || 'Kısa Süreli Bakım Çalışması';
  const message =
    maintenance.message?.trim() ||
    'Oyunumuzu geliştirmek ve güncellemek için kısa bir bakım molasındayız. Çalışma tamamlandığında tekrar giriş yapabilirsin.';

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="maintenance-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950 p-4 sm:p-6 overflow-y-auto"
    >
      {/* Subtle diagonal caution top/bottom accent stripes */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-2 bg-amber-500/85"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-45deg, #f59e0b, #f59e0b 14px, #0f172a 14px, #0f172a 28px)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 h-2 bg-amber-500/85"
        style={{
          backgroundImage:
            'repeating-linear-gradient(-45deg, #f59e0b, #f59e0b 14px, #0f172a 14px, #0f172a 28px)',
        }}
      />

      <div className="w-full max-w-md rounded-2xl border border-amber-400/40 bg-slate-900/95 shadow-2xl overflow-hidden">
        <div className="border-b border-white/10 bg-slate-950/75 px-6 pt-6 pb-5 text-center">
          <div className="mx-auto mb-3.5 flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/15 text-amber-400">
            <Wrench className="h-8 w-8" />
          </div>
          <div className="text-[11px] font-bold tracking-[0.22em] text-amber-400 uppercase">
            MAHALLE KRALI · v{APP_VERSION}
          </div>
          <h1
            id="maintenance-title"
            className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white"
          >
            BAKIMDAYIZ
          </h1>
          <p className="mt-1 text-sm font-semibold text-amber-200/90">{title}</p>
        </div>

        <div className="px-6 py-5 space-y-4">
          <p className="text-center text-sm leading-relaxed text-slate-200">{message}</p>

          {maintenance.estimatedEnd && (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs font-semibold text-amber-200">
              <Clock className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Tahmini Açılış: {maintenance.estimatedEnd}</span>
            </div>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-950/45 px-3.5 py-3 text-xs leading-relaxed text-emerald-200">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Paran, motosikletlerin, evlerin ve tüm ilerlemen otomatik olarak kaydedildi. Bakım
              bittiğinde kaldığın yerden devam edeceksin.
            </span>
          </div>

          <button
            type="button"
            onClick={onRetry}
            disabled={isChecking}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-65 px-4 text-sm font-extrabold text-slate-950 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${isChecking ? 'animate-spin' : ''}`} />
            {isChecking ? 'Kontrol Ediliyor...' : 'Tekrar Kontrol Et'}
          </button>

          <div className="text-center text-[11px] text-slate-400">
            {lastStatusText
              ? lastStatusText
              : 'Oyun her 15 saniyede bir otomatik kontrol edilir.'}
            {lastCheckedAt ? ` · Son kontrol: ${lastCheckedAt}` : ''}
          </div>
        </div>
      </div>
    </div>
  );
};
