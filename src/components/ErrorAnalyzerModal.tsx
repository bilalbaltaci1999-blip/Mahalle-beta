import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  AutoAnalysisReport,
  DiagnosticFixAction,
  DiagnosticSeverity,
  formatAnalysisText,
  runAutomaticErrorAnalysis,
} from '../game/errorAnalyzer';
import { clearRecentErrors, subscribeErrors } from '../game/errorReporter';

interface ErrorAnalyzerModalProps {
  open: boolean;
  graphicsQuality: string;
  onClose: () => void;
  onApplyLowGraphics: () => void;
  onValidateSave: () => void;
  onOpenSupportWithAnalysis: (summary: string, category: string) => void;
}

type AnalyzerTab = 'analysis' | 'logs' | 'reports';

const SEVERITY_META: Record<
  DiagnosticSeverity,
  { label: string; badge: string; border: string; icon: React.ReactNode }
> = {
  critical: {
    label: 'KRİTİK',
    badge: 'border-rose-400/50 bg-rose-500/20 text-rose-200',
    border: 'border-rose-500/40 bg-rose-950/35',
    icon: <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />,
  },
  warn: {
    label: 'UYARI',
    badge: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
    border: 'border-amber-500/35 bg-amber-950/30',
    icon: <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />,
  },
  info: {
    label: 'ÖNERİ',
    badge: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    border: 'border-sky-500/30 bg-sky-950/25',
    icon: <Info className="h-4 w-4 text-sky-300 shrink-0" />,
  },
  ok: {
    label: 'TEMİZ',
    badge: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
    border: 'border-emerald-500/30 bg-emerald-950/25',
    icon: <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />,
  },
};

export const ErrorAnalyzerModal: React.FC<ErrorAnalyzerModalProps> = ({
  open,
  graphicsQuality,
  onClose,
  onApplyLowGraphics,
  onValidateSave,
  onOpenSupportWithAnalysis,
}) => {
  const [tab, setTab] = useState<AnalyzerTab>('analysis');
  const [report, setReport] = useState<AutoAnalysisReport>(() =>
    runAutomaticErrorAnalysis({ graphicsQuality })
  );
  const [scanning, setScanning] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const runScan = useCallback(() => {
    setScanning(true);
    setActionMessage(null);
    window.setTimeout(() => {
      setReport(runAutomaticErrorAnalysis({ graphicsQuality }));
      setScanning(false);
    }, 180);
  }, [graphicsQuality]);

  useEffect(() => {
    if (!open) return;
    setTab('analysis');
    setCopied(false);
    setActionMessage(null);
    setReport(runAutomaticErrorAnalysis({ graphicsQuality }));
    return subscribeErrors(() => {
      setReport(runAutomaticErrorAnalysis({ graphicsQuality }));
    });
  }, [open, graphicsQuality]);

  if (!open) return null;

  const handleClearCacheAndReload = async () => {
    setActionMessage('Önbellek temizleniyor...');
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
      if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    } catch {
      // Ignore browser cache clear errors
    }
    window.setTimeout(() => {
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('_u', Date.now().toString(36));
        window.location.replace(u.toString());
      } catch {
        window.location.reload();
      }
    }, 250);
  };

  const handleFixAction = (action: DiagnosticFixAction) => {
    if (action === 'low_graphics') {
      onApplyLowGraphics();
      setActionMessage('Düşük grafik modu uygulandı. Kasma ve ısınma azalır.');
      window.setTimeout(() => {
        setReport(runAutomaticErrorAnalysis({ graphicsQuality: 'low' }));
      }, 100);
      return;
    }
    if (action === 'validate_save') {
      onValidateSave();
      setActionMessage('Kayıt dosyası doğrulandı ve güvenli biçimde onarıldı.');
      runScan();
      return;
    }
    if (action === 'clear_cache') {
      void handleClearCacheAndReload();
      return;
    }
    if (action === 'open_support') {
      onOpenSupportWithAnalysis(
        formatAnalysisText(report),
        report.overall === 'critical' ? '3D / Görüntü' : 'Donma / Kasma'
      );
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatAnalysisText(report));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setActionMessage('Kopyalama desteklenmiyor.');
    }
  };

  const handleClearLogs = () => {
    clearRecentErrors();
    setActionMessage('Canlı hata günlükleri temizlendi.');
    setReport(runAutomaticErrorAnalysis({ graphicsQuality }));
  };

  const scoreColor =
    report.healthScore >= 85
      ? 'text-emerald-300'
      : report.healthScore >= 60
        ? 'text-amber-300'
        : 'text-rose-300';

  const scoreBar =
    report.healthScore >= 85
      ? 'from-emerald-500 to-teal-300'
      : report.healthScore >= 60
        ? 'from-amber-500 to-yellow-300'
        : 'from-rose-500 to-orange-400';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Otomatik Hata Analizi"
      className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/90 p-2.5 sm:p-4 safe-top safe-bottom safe-left safe-right"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-300/20 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="shrink-0 flex items-center justify-between gap-2.5 border-b border-white/10 bg-gradient-to-r from-[#132038] to-[#0b1322] px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
              <Activity className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-white leading-none truncate">
                OTOMATİK HATA ANALİZİ
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-300 truncate">
                Kayıtlı hataları, donmaları ve grafik sağlığını anında tara
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={runScan}
              disabled={scanning}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-60 px-2.5 text-[11px] font-bold text-cyan-200 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
              <span>{scanning ? 'Taranıyor' : 'Tara'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Kapat"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Health Bar + Tabs */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/60 px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex flex-col leading-none">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Sağlık
              </span>
              <span className={`font-mono-num text-lg font-extrabold ${scoreColor}`}>
                {report.healthScore}/100
              </span>
            </div>
            <div className="h-2 flex-1 max-w-[160px] overflow-hidden rounded-full bg-slate-800 ring-1 ring-white/10">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${scoreBar} transition-all duration-300`}
                style={{ width: `${report.healthScore}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1 rounded-lg border border-white/10 bg-slate-950 p-0.5 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setTab('analysis')}
              className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                tab === 'analysis' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Analiz ({report.findings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                tab === 'logs' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Günlük ({report.errorCount})
            </button>
            <button
              type="button"
              onClick={() => setTab('reports')}
              className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                tab === 'reports' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              Rapor ({report.reportCount})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 space-y-3">
          {actionMessage && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/50 px-3 py-2 text-xs font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{actionMessage}</span>
            </div>
          )}

          {tab === 'analysis' && (
            <>
              {/* Compact System Probe */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">WebGL / GPU</div>
                  <div className="mt-0.5 truncate font-bold text-white">
                    {report.probe.webgl2 ? 'WebGL2 Açık' : 'Kısıtlı'}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">Çözünürlük</div>
                  <div className="mt-0.5 font-mono-num font-bold text-white">
                    {report.probe.viewport} @{report.probe.dpr}x
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">Grafik / Sürüm</div>
                  <div className="mt-0.5 font-bold text-amber-300 uppercase">
                    {report.probe.graphicsQuality} · v{report.probe.appVersion}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">Kayıt / Ağ</div>
                  <div className="mt-0.5 font-bold text-emerald-300">
                    {report.probe.saveValid ? 'Sağlam' : 'Hatalı'} ·{' '}
                    {report.probe.online ? 'Çevrimiçi' : 'Çevrimdışı'}
                  </div>
                </div>
              </div>

              {/* Overall Summary */}
              <div
                className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs ${SEVERITY_META[report.overall].border}`}
              >
                {SEVERITY_META[report.overall].icon}
                <div className="min-w-0 leading-relaxed text-slate-100">
                  <span className="font-bold">Özet: </span>
                  {report.summary}
                </div>
              </div>

              {/* Findings List */}
              {report.findings.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-emerald-400/25 bg-emerald-950/20 px-4 py-7 text-center">
                  <ShieldCheck className="h-9 w-9 text-emerald-400" />
                  <div className="mt-2 font-display text-xl font-extrabold text-white">
                    Her Şey Sorunsuz
                  </div>
                  <p className="mt-1 max-w-sm text-xs text-slate-300">
                    Kayıtlı çökme, kasma veya depolama hatası tespit edilmedi. Yine de bir sorun fark
                    edersen aşağıdaki Destek düğmesinden bildirebilirsin.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {report.findings.map((finding) => {
                    const meta = SEVERITY_META[finding.severity];
                    return (
                      <div
                        key={finding.id}
                        className={`rounded-xl border p-3 space-y-1.5 ${meta.border}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {meta.icon}
                            <span className="text-xs font-extrabold text-white truncate">
                              {finding.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-extrabold ${meta.badge}`}>
                              {meta.label}
                            </span>
                            <span className="rounded bg-slate-900/80 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-300">
                              {finding.count}×
                            </span>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {finding.recommendation}
                        </p>
                        {finding.fixAction && finding.fixLabel && (
                          <button
                            type="button"
                            onClick={() => handleFixAction(finding.fixAction!)}
                            className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-slate-900/90 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-amber-200 cursor-pointer"
                          >
                            <Wrench className="h-3 w-3" />
                            <span>{finding.fixLabel}</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Preventative Tools */}
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleFixAction('low_graphics')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-500/12 hover:bg-amber-500/20 px-3 text-[11px] font-bold text-amber-200 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Hızlandırma Modu (Düşük Grafik)
                </button>
                <button
                  type="button"
                  onClick={() => handleFixAction('clear_cache')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 px-3 text-[11px] font-bold text-slate-200 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Önbelleği Temizle
                </button>
              </div>
            </>
          )}

          {tab === 'logs' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300">
                  Yakalanan canlı kayıtlar ({report.errorCount})
                </span>
                {report.errorCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearLogs}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-300 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                    Temizle
                  </button>
                )}
              </div>
              {report.analyzedLogs.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 px-4 py-6 text-center text-xs text-slate-400">
                  Bu oturumda yakalanan hata kaydı yok.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {report.analyzedLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-lg border border-white/10 bg-slate-900/80 px-3 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                        <span className="font-bold text-amber-300 uppercase">
                          {log.severity} · {log.source}
                        </span>
                        <span className="font-mono-num">
                          {new Date(log.at).toLocaleTimeString('tr-TR')}
                        </span>
                      </div>
                      <div className="mt-0.5 text-slate-200 break-words">{log.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'reports' && (
            <div className="space-y-2">
              {report.analyzedReports.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/60 px-4 py-6 text-center text-xs text-slate-400">
                  Henüz bu cihazdan gönderilmiş kullanıcı hata raporu bulunmuyor.
                </div>
              ) : (
                report.analyzedReports.map((rep) => (
                  <div
                    key={rep.ticketId}
                    className="rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-[11px] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white">
                        {rep.category} · <span className="font-mono-num text-amber-300">{rep.ticketId}</span>
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(rep.createdAt).toLocaleDateString('tr-TR')}
                      </span>
                    </div>
                    <p className="text-slate-300 break-words">{rep.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-900/80 px-4 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-slate-800 hover:bg-slate-700 px-3 text-xs font-bold text-slate-100 cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? 'Kopyalandı' : 'Raporu Kopyala'}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              onOpenSupportWithAnalysis(
                formatAnalysisText(report),
                report.overall === 'critical' ? '3D / Görüntü' : 'Donma / Kasma'
              )
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 text-xs font-extrabold text-slate-950 cursor-pointer"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            <span>Hata Bildir / Destek</span>
          </button>
        </div>
      </div>
    </div>
  );
};
