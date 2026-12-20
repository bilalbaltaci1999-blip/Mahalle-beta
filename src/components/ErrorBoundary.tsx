import React from 'react';
import {
  buildSupportMailtoUrl,
  formatSupportReportText,
  recordLiveError,
  submitSupportReport,
  SupportReport,
} from '../game/errorReporter';
import { resetSaveData } from '../game/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  report: SupportReport | null;
  copied: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
    report: null,
    copied: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      message: error?.message || 'Bilinmeyen uygulama hatası',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    recordLiveError('crash', 'ErrorBoundary', error, info.componentStack ?? undefined);
    const report = submitSupportReport({
      category: 'Oyun Çökmesi',
      message: error?.message || 'Beklenmeyen arayüz hatası',
      contact: '',
      includeLogs: true,
      screen: 'crash',
      graphicsQuality: 'auto',
    });
    this.setState({ report });
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetAndReload = (): void => {
    try {
      resetSaveData();
    } catch {
      // Ignore storage errors during emergency reset
    }
    window.location.reload();
  };

  private handleCopyReport = async (): Promise<void> => {
    if (!this.state.report) return;
    try {
      await navigator.clipboard.writeText(formatSupportReportText(this.state.report));
      this.setState({ copied: true });
    } catch {
      // Ignore clipboard failure
    }
  };

  public render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-rose-500/30 bg-slate-900 p-6 shadow-2xl space-y-4">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-white">
              Beklenmeyen Bir Hata Oluştu
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Hata kalkanı sorunu yakaladı ve destek raporu olarak kaydetti. Sayfayı yenileyerek kaldığın yerden devam edebilirsin.
            </p>
          </div>

          {this.state.report && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-950/40 px-3.5 py-2.5 text-xs">
              <span className="font-semibold text-amber-200">
                Talep No:{' '}
                <span className="font-mono-num text-white">{this.state.report.ticketId}</span>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void this.handleCopyReport()}
                  className="rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-700"
                >
                  {this.state.copied ? 'Kopyalandı' : 'Kopyala'}
                </button>
                <a
                  href={buildSupportMailtoUrl(this.state.report)}
                  className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                >
                  Desteğe Gönder
                </a>
              </div>
            </div>
          )}

          <details className="rounded-xl border border-white/10 bg-slate-950/70 p-3 text-xs text-slate-400">
            <summary className="cursor-pointer font-medium text-slate-300">
              Teknik Detay
            </summary>
            <p className="mt-2 break-words font-mono text-[11px] text-rose-300">
              {this.state.message}
            </p>
          </details>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="flex-1 min-h-[44px] rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              Oyunu Yeniden Başlat
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="flex-1 min-h-[44px] rounded-xl border border-rose-500/35 bg-rose-950/40 px-4 py-2.5 text-sm font-semibold text-rose-200 hover:bg-rose-900/50"
            >
              Kaydı Sıfırla ve Başlat
            </button>
          </div>
        </div>
      </div>
    );
  }
}
