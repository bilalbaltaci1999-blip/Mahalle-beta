import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  LifeBuoy,
  Mail,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildSupportMailtoUrl,
  clearRecentErrors,
  formatSupportReportText,
  getRecentErrors,
  getSubmittedReports,
  LiveErrorEntry,
  submitSupportReport,
  subscribeErrors,
  SUPPORT_EMAIL,
  SupportReport,
} from '../game/errorReporter';

interface SupportModalProps {
  currentScreen: string;
  graphicsQuality: string;
  initialMessage?: string;
  initialCategory?: string;
  onClose: () => void;
}

const CATEGORIES = [
  'Donma / Kasma',
  'Ses / Efekt',
  '3D / Görüntü',
  'Kayıt / Görev',
  'Kontroller',
  'Diğer',
];

export const SupportModal: React.FC<SupportModalProps> = ({
  currentScreen,
  graphicsQuality,
  initialMessage = '',
  initialCategory = 'Donma / Kasma',
  onClose,
}) => {
  const [category, setCategory] = useState<string>(initialCategory);
  const [message, setMessage] = useState<string>(initialMessage);
  const [contact, setContact] = useState<string>('');
  const [includeLogs, setIncludeLogs] = useState<boolean>(true);
  const [logs, setLogs] = useState<LiveErrorEntry[]>(() => getRecentErrors());
  const [history, setHistory] = useState<SupportReport[]>(() => getSubmittedReports());
  const [latestReport, setLatestReport] = useState<SupportReport | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  useEffect(() => {
    return subscribeErrors(() => {
      setLogs(getRecentErrors());
    });
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const report = submitSupportReport({
      category,
      message,
      contact,
      includeLogs,
      screen: currentScreen,
      graphicsQuality,
    });
    setLatestReport(report);
    setHistory(getSubmittedReports());
    setCopied(false);
    setMessage('');
  };

  const handleCopy = async (report: SupportReport) => {
    const text = formatSupportReportText(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Safe fallback for restricted browsers/iframes
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2200);
      } catch {
        // Ignore clipboard denial
      }
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/88 p-2.5 sm:p-4 safe-top safe-bottom safe-left safe-right">
      <div className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <LifeBuoy className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white leading-none">
                HATA BİLDİR &amp; DESTEK
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Canlı hata koruma aktif · Destek raporları cihaz ve hata kayıtlarını ekler
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 sm:px-5 space-y-4">
          {/* Live Error Shield Status */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              {logs.length === 0 ? (
                <>
                  <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                  <span className="font-semibold text-emerald-300">
                    Canlı hata kalkanı aktif — şu ana kadar hata yakalanmadı.
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  <span className="font-semibold text-amber-200">
                    {logs.length} canlı hata / takılma kaydı yakalandı.
                  </span>
                </>
              )}
            </div>
            {logs.length > 0 && (
              <button
                type="button"
                onClick={() => clearRecentErrors()}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/10 bg-slate-800 px-2.5 text-[10px] font-bold text-slate-300 hover:text-white"
              >
                <Trash2 className="h-3 w-3" />
                Temizle
              </button>
            )}
          </div>

          {/* Submitted Report Confirmation */}
          {latestReport && (
            <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                  <Check className="h-4 w-4 text-emerald-400" />
                  Rapor oluşturuldu: <span className="font-mono-num text-white">{latestReport.ticketId}</span>
                </div>
              </div>
              <p className="text-[11px] text-emerald-100/85">
                Rapor kaydedildi. Aşağıdaki tuşlarla doğrudan destek ekibine e-posta olarak gönderebilir veya metni kopyalayabilirsin ({SUPPORT_EMAIL}).
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildSupportMailtoUrl(latestReport)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-bold text-white hover:bg-emerald-500"
                >
                  <Mail className="h-3.5 w-3.5" />
                  E-posta ile Gönder
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopy(latestReport)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/20 bg-slate-900 px-3.5 text-xs font-bold text-slate-100 hover:bg-slate-800"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Kopyalandı' : 'Raporu Kopyala'}
                </button>
              </div>
            </div>
          )}

          {/* Report Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-slate-200">Sorun Kategorisi</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`min-h-[36px] rounded-xl border px-2.5 text-[11px] font-bold transition-colors ${
                      category === cat
                        ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                        : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-200">
                Ne oldu? (Kısaca yaz)
              </label>
              <textarea
                rows={3}
                maxLength={1200}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Örn: Garajı açınca ekran 2 saniye takıldı..."
                className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-200">
                İletişim / E-posta (İsteğe bağlı)
              </label>
              <input
                type="text"
                maxLength={100}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="ornek@mail.com"
                className="w-full min-h-[40px] rounded-xl border border-white/15 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLogs}
                onChange={(e) => setIncludeLogs(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              <span>
                Yakalanan canlı hata kayıtlarını ve cihaz bilgilerini rapora ekle ({logs.length} kayıt)
              </span>
            </label>

            <button
              type="submit"
              className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-amber-400"
            >
              <Send className="h-4 w-4" />
              Destek Raporu Oluştur
            </button>
          </form>

          {/* Live Error Log Preview */}
          {logs.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Son Yakalanan Hatalar
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-xl border border-white/10 bg-slate-900/65 p-2.5">
                {logs.slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-white/5 bg-slate-950/80 px-2.5 py-1.5 text-[10px]"
                  >
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span className="font-bold uppercase text-amber-300">
                        {log.severity} · {log.source}
                      </span>
                      <span className="font-mono-num">
                        {new Date(log.at).toLocaleTimeString('tr-TR')}
                      </span>
                    </div>
                    <div className="mt-0.5 break-words text-slate-200">{log.message}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Previous Saved Tickets */}
          {history.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Kaydedilen Raporlar ({history.length})
              </div>
              <div className="space-y-1.5">
                {history.slice(0, 4).map((rep) => (
                  <div
                    key={rep.ticketId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white">
                        <span className="font-mono-num text-amber-300">{rep.ticketId}</span> · {rep.category}
                      </div>
                      <div className="truncate text-slate-400">{rep.message}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(rep)}
                      className="shrink-0 rounded-lg border border-white/15 bg-slate-800 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                    >
                      Kopyala
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
