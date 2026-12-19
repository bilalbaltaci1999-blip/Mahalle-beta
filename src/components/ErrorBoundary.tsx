import React from 'react';
import { resetSaveData } from '../game/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Bilinmeyen uygulama hatası',
    };
  }

  public componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[MAHALLE KRALI] Kritik arayüz hatası:', error, info.componentStack);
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
              Oyun oturumu geçici bir teknik sorunla karşılaştı. Sayfayı yenileyerek kaldığın yerden devam edebilirsin.
            </p>
          </div>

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
