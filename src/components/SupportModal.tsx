import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Inbox,
  LifeBuoy,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALLOWED_REPORT_CATEGORIES,
  CloudSupportReportRecord,
  consumeGoogleRedirectResult,
  deleteSupportReportAsAdmin,
  fetchAllSupportReportsForAdmin,
  fetchMySupportReports,
  formatGoogleAuthError,
  isSupportAdmin,
  ReportStatus,
  signInWithGoogleForSupport,
  signInWithGoogleRedirectForSupport,
  signOutSupportAuth,
  subscribeSupportAuth,
  updateSupportReportStatus,
  uploadSupportReportToCloud,
} from '../firebase';
import {
  buildSupportMailtoUrl,
  clearRecentErrors,
  formatSupportReportText,
  getRecentErrors,
  getSubmittedReports,
  LiveErrorEntry,
  markReportCloudSynced,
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

type ModalTab = 'report' | 'cloud' | 'admin';

const STATUS_META: Record<ReportStatus, { label: string; cls: string }> = {
  open: {
    label: 'Açık',
    cls: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  },
  reviewing: {
    label: 'İnceleniyor',
    cls: 'border-sky-400/50 bg-sky-500/15 text-sky-200',
  },
  resolved: {
    label: 'Çözüldü',
    cls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200',
  },
};

export const SupportModal: React.FC<SupportModalProps> = ({
  currentScreen,
  graphicsQuality,
  initialMessage = '',
  initialCategory = 'Donma / Kasma',
  onClose,
}) => {
  const [tab, setTab] = useState<ModalTab>('report');
  const [category, setCategory] = useState<string>(initialCategory);
  const [message, setMessage] = useState<string>(initialMessage);
  const [contact, setContact] = useState<string>('');
  const [includeLogs, setIncludeLogs] = useState<boolean>(true);
  const [logs, setLogs] = useState<LiveErrorEntry[]>(() => getRecentErrors());
  const [history, setHistory] = useState<SupportReport[]>(() => getSubmittedReports());
  const [latestReport, setLatestReport] = useState<SupportReport | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  // Firebase Auth & Cloud Sync State
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [myCloudReports, setMyCloudReports] = useState<CloudSupportReportRecord[]>([]);
  const [adminReports, setAdminReports] = useState<CloudSupportReportRecord[]>([]);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [canTryRedirect, setCanTryRedirect] = useState<boolean>(false);

  const admin = isSupportAdmin(user);

  useEffect(() => {
    return subscribeErrors(() => {
      setLogs(getRecentErrors());
    });
  }, []);

  useEffect(() => {
    const unsub = subscribeSupportAuth((nextUser) => {
      setUser(nextUser);
    });
    void consumeGoogleRedirectResult()
      .then((redirectUser) => {
        if (redirectUser) {
          setUser(redirectUser);
          setCanTryRedirect(false);
          setCloudError(null);
          setCloudNotice(`Bulut bağlantısı açıldı (${redirectUser.email ?? 'Google'}).`);
        }
      })
      .catch((err) => {
        const details = formatGoogleAuthError(err);
        if (!details.silent) {
          setCloudError(details.message);
          setCanTryRedirect(details.canTryRedirect);
        }
      });
    return unsub;
  }, []);

  const loadMyCloud = useCallback(async (uid: string) => {
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const items = await fetchMySupportReports(uid);
      setMyCloudReports(items);
    } catch {
      setCloudError('Bulut raporları yüklenemedi. Bağlantını kontrol et.');
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  const loadAdminCloud = useCallback(async () => {
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const items = await fetchAllSupportReportsForAdmin();
      setAdminReports(items);
    } catch {
      setCloudError('Yönetici kutusu yüklenemedi.');
    } finally {
      setLoadingCloud(false);
    }
  }, []);

  useEffect(() => {
    if (tab === 'cloud' && user) {
      void loadMyCloud(user.uid);
    } else if (tab === 'admin' && admin) {
      void loadAdminCloud();
    }
  }, [tab, user, admin, loadMyCloud, loadAdminCloud]);

  const handleGoogleSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    setCloudNotice(null);
    setCanTryRedirect(false);
    try {
      const signedUser = await signInWithGoogleForSupport();
      setUser(signedUser);
      setCloudNotice(`Bulut bağlantısı açıldı (${signedUser.email ?? 'Google'}).`);
    } catch (err) {
      const details = formatGoogleAuthError(err);
      setCanTryRedirect(details.canTryRedirect);
      if (details.silent) {
        setCloudNotice(details.message);
      } else {
        setCloudError(details.message);
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleRedirectSignIn = async () => {
    setAuthBusy(true);
    setCloudError(null);
    setCloudNotice('Google giriş sayfasına yönlendiriliyorsun...');
    try {
      await signInWithGoogleRedirectForSupport();
    } catch (err) {
      const details = formatGoogleAuthError(err);
      setCloudNotice(null);
      setCloudError(details.message);
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOutSupportAuth();
      setMyCloudReports([]);
      setAdminReports([]);
      if (tab === 'admin') setTab('report');
      setCloudNotice('Bulut oturumu kapatıldı.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setCloudError(null);
    setCloudNotice(null);

    const report = submitSupportReport({
      category,
      message,
      contact: contact || user?.email || '',
      includeLogs,
      screen: currentScreen,
      graphicsQuality,
    });

    if (user && user.emailVerified) {
      try {
        const cloudId = await uploadSupportReportToCloud(report);
        markReportCloudSynced(report.ticketId, cloudId);
        report.cloudId = cloudId;
        report.cloudSynced = true;
        setCloudNotice('Rapor buluta kaydedildi ve destek kutusuna düştü.');
      } catch {
        setCloudError('Buluta yüklenemedi; rapor cihazına güvenle kaydedildi.');
      }
    }

    setLatestReport(report);
    setHistory(getSubmittedReports());
    setCopied(false);
    setMessage('');
    setSubmitting(false);
  };

  const handleManualUpload = async (rep: SupportReport) => {
    if (!user || !user.emailVerified || rep.cloudSynced) return;
    setCloudError(null);
    setCloudNotice(null);
    setUpdatingId(rep.ticketId);
    try {
      const cloudId = await uploadSupportReportToCloud(rep);
      markReportCloudSynced(rep.ticketId, cloudId);
      setHistory(getSubmittedReports());
      if (latestReport?.ticketId === rep.ticketId) {
        setLatestReport({ ...latestReport, cloudId, cloudSynced: true });
      }
      setCloudNotice(`${rep.ticketId} buluta yüklendi.`);
    } catch {
      setCloudError(`${rep.ticketId} buluta gönderilemedi.`);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAdminStatus = async (item: CloudSupportReportRecord, nextStatus: ReportStatus) => {
    setUpdatingId(item.id);
    setCloudError(null);
    try {
      const note = draftNotes[item.id] ?? item.adminNote;
      await updateSupportReportStatus(item.id, nextStatus, note);
      setAdminReports((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, status: nextStatus, adminNote: note.trim().slice(0, 400) } : r))
      );
    } catch {
      setCloudError('Durum güncellenemedi.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleAdminDelete = async (item: CloudSupportReportRecord) => {
    setUpdatingId(item.id);
    setCloudError(null);
    try {
      await deleteSupportReportAsAdmin(item.id);
      setAdminReports((prev) => prev.filter((r) => r.id !== item.id));
    } catch {
      setCloudError('Rapor silinemedi.');
    } finally {
      setUpdatingId(null);
    }
  };

  const handleCopy = async (report: SupportReport) => {
    const text = formatSupportReportText(report);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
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
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/90 p-2 sm:p-4 safe-top safe-bottom safe-left safe-right">
      <div className="flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-300">
              <LifeBuoy className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-white leading-none">
                HATA BİLDİR &amp; DESTEK
              </h2>
              <p className="mt-0.5 truncate text-[10px] sm:text-[11px] text-slate-400">
                Canlı hata kalkanı · Bulut destek kutusu aktif
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cloud Auth Bar + Compact Tabs */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/50 px-4 py-2 sm:px-5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('report')}
              className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                tab === 'report'
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              Bildir
            </button>
            <button
              type="button"
              onClick={() => setTab('cloud')}
              className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                tab === 'cloud'
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              Bulut Kayıtlarım
            </button>
            {admin && (
              <button
                type="button"
                onClick={() => setTab('admin')}
                className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors ${
                  tab === 'admin'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 text-emerald-300 hover:text-white border border-emerald-500/30'
                }`}
              >
                <Inbox className="h-3.5 w-3.5" />
                Yönetim
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300 max-w-[170px] truncate">
                  <Cloud className="h-3 w-3 shrink-0" />
                  {user.email}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={() => void handleSignOut()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                >
                  <LogOut className="h-3 w-3" />
                  Çıkış
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
              >
                {authBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogIn className="h-3 w-3" />}
                Google ile Bulut Eşitle
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 space-y-3">
          {cloudNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/60 px-3 py-2 text-[11px] font-semibold text-emerald-200">
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span>{cloudNotice}</span>
            </div>
          )}
          {cloudError && (
            <div className="flex flex-col gap-2 rounded-xl border border-rose-400/40 bg-rose-950/60 px-3 py-2.5 text-[11px] font-semibold text-rose-200">
              <div className="flex items-start gap-2">
                <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span className="leading-relaxed">{cloudError}</span>
              </div>
              {canTryRedirect && !user && (
                <div className="flex flex-wrap gap-2 pl-5">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleGoogleRedirectSignIn()}
                    className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/20 px-2.5 text-[10px] font-bold text-sky-100 hover:bg-sky-500/30 disabled:opacity-50"
                  >
                    <LogIn className="h-3 w-3" />
                    Yönlendirmeyle Giriş Yap
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'report' && (
            <>
              {/* Live Error Shield Status */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/75 px-3 py-2">
                <div className="flex items-center gap-2 text-[11px]">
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
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-white/10 bg-slate-800 px-2 text-[10px] font-bold text-slate-300 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    Temizle
                  </button>
                )}
              </div>

              {/* Submitted Report Confirmation */}
              {latestReport && (
                <div className="rounded-xl border border-emerald-400/45 bg-emerald-950/55 p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-200">
                      <Check className="h-4 w-4 text-emerald-400" />
                      Rapor hazır:{' '}
                      <span className="font-mono-num text-white">{latestReport.ticketId}</span>
                    </div>
                    {latestReport.cloudSynced ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                        <Cloud className="h-3 w-3" />
                        Bulutta
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                        Cihazda
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-emerald-100/85">
                    {latestReport.cloudSynced
                      ? 'Rapor bulut destek kutusuna iletildi. İstersen ayrıca kopyalayabilir veya e-posta atabilirsin.'
                      : `Rapor cihazına kaydedildi. Buluta otomatik yüklemek için üstten Google ile giriş yapabilir veya e-posta atabilirsin (${SUPPORT_EMAIL}).`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildSupportMailtoUrl(latestReport)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-600 px-3 text-[11px] font-bold text-white hover:bg-emerald-500"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      E-posta ile Gönder
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopy(latestReport)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/20 bg-slate-900 px-3 text-[11px] font-bold text-slate-100 hover:bg-slate-800"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copied ? 'Kopyalandı' : 'Kopyala'}
                    </button>
                  </div>
                </div>
              )}

              {/* Report Form */}
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-2.5">
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-slate-200">Sorun Kategorisi</div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ALLOWED_REPORT_CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[34px] rounded-xl border px-2 text-[11px] font-bold transition-colors ${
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

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-slate-200">
                      Ne oldu? (Kısaca yaz)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1200}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Örn: Garajı açınca ekran kısa süre takıldı..."
                      className="w-full rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-200">
                      İletişim (İsteğe bağlı)
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder={user?.email ?? 'ornek@mail.com'}
                      className="w-full min-h-[40px] rounded-xl border border-white/15 bg-slate-900 px-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-[11px] text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLogs}
                    onChange={(e) => setIncludeLogs(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                  <span>
                    Yakalanan canlı hata kayıtlarını ve cihaz bilgilerini ekle ({logs.length} kayıt)
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-xs sm:text-sm font-extrabold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  {user?.emailVerified
                    ? 'Buluta Gönder ve Rapor Oluştur'
                    : 'Destek Raporu Oluştur (Cihaz)'}
                </button>
              </form>

              {/* Recent Local History */}
              {history.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Son Kaydedilen Raporlar ({history.length})
                  </div>
                  <div className="space-y-1.5">
                    {history.slice(0, 4).map((rep) => (
                      <div
                        key={rep.ticketId}
                        className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-bold text-white">
                            <span className="font-mono-num text-amber-300">{rep.ticketId}</span>
                            <span className="text-slate-400">· {rep.category}</span>
                            {rep.cloudSynced && (
                              <Cloud className="h-3 w-3 text-emerald-400 shrink-0" />
                            )}
                          </div>
                          <div className="truncate text-slate-400">{rep.message}</div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {user?.emailVerified && !rep.cloudSynced && (
                            <button
                              type="button"
                              disabled={updatingId === rep.ticketId}
                              onClick={() => void handleManualUpload(rep)}
                              className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                            >
                              Buluta At
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleCopy(rep)}
                            className="rounded-lg border border-white/15 bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                          >
                            Kopyala
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === 'cloud' && (
            <div className="space-y-3">
              {!user ? (
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 text-center space-y-3">
                  <Cloud className="mx-auto h-9 w-9 text-sky-300" />
                  <p className="text-xs text-slate-300">
                    Gönderdiğin raporların durumunu bulutta görmek için Google ile giriş yap.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleSignIn()}
                      className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-sky-500 px-4 text-xs font-extrabold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
                    >
                      {authBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                      Google ile Giriş Yap
                    </button>
                    {canTryRedirect && (
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleGoogleRedirectSignIn()}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-sky-400/50 bg-sky-500/15 px-3.5 text-xs font-bold text-sky-100 hover:bg-sky-500/25 disabled:opacity-50"
                      >
                        Yönlendirmeyle Dene
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-bold text-slate-200">
                      Buluttaki Raporlarım ({myCloudReports.length})
                    </div>
                    <button
                      type="button"
                      disabled={loadingCloud}
                      onClick={() => void loadMyCloud(user.uid)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800"
                    >
                      <RefreshCw className={`h-3 w-3 ${loadingCloud ? 'animate-spin' : ''}`} />
                      Yenile
                    </button>
                  </div>

                  {loadingCloud ? (
                    <div className="py-8 text-center text-xs text-slate-400">
                      <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-sky-400" />
                      Yükleniyor...
                    </div>
                  ) : myCloudReports.length === 0 ? (
                    <div className="rounded-xl border border-white/10 bg-slate-900/50 p-5 text-center text-xs text-slate-400">
                      Henüz buluta yüklenmiş bir destek raporun yok.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {myCloudReports.map((item) => {
                        const meta = STATUS_META[item.status];
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl border border-white/10 bg-slate-900/70 p-3 space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-xs font-bold text-white">
                                <span className="font-mono-num text-amber-300">{item.ticketId}</span>{' '}
                                · {item.category}
                              </div>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-200">{item.message}</p>
                            {item.adminNote && (
                              <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/40 px-2.5 py-1.5 text-[10px] text-emerald-200">
                                <strong>Destek Notu:</strong> {item.adminNote}
                              </div>
                            )}
                            <div className="text-[10px] text-slate-400 font-mono-num">
                              {new Date(item.createdAtMs).toLocaleString('tr-TR')} · v{item.appVersion} · {item.logCount} log
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {tab === 'admin' && admin && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold text-emerald-300">
                  Tüm Bulut Raporları ({adminReports.length})
                </div>
                <button
                  type="button"
                  disabled={loadingCloud}
                  onClick={() => void loadAdminCloud()}
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 bg-slate-900 px-2.5 text-[10px] font-bold text-slate-200 hover:bg-slate-800"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingCloud ? 'animate-spin' : ''}`} />
                  Yenile
                </button>
              </div>

              {loadingCloud ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-emerald-400" />
                  Raporlar getiriliyor...
                </div>
              ) : adminReports.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-slate-900/50 p-5 text-center text-xs text-slate-400">
                  Bulutta henüz gelen rapor yok.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {adminReports.map((item) => {
                    const meta = STATUS_META[item.status];
                    const busy = updatingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/12 bg-slate-900/80 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-bold text-white">
                            <span className="font-mono-num text-amber-300">{item.ticketId}</span>{' '}
                            · {item.category}
                          </div>
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-100">{item.message}</p>
                        <div className="text-[10px] text-slate-400 break-words">
                          {item.ownerEmail} · {item.screen} / {item.graphicsQuality} · v{item.appVersion}
                          <br />
                          {item.deviceInfo}
                        </div>
                        {item.errorLogsSummary && (
                          <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded-lg border border-white/10 bg-slate-950 p-2 font-mono text-[9px] text-amber-200/90">
                            {item.errorLogsSummary}
                          </pre>
                        )}
                        <input
                          type="text"
                          maxLength={400}
                          value={draftNotes[item.id] ?? item.adminNote}
                          onChange={(e) =>
                            setDraftNotes((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Oyuncuya kısa çözüm notu yaz..."
                          className="w-full min-h-[34px] rounded-lg border border-white/15 bg-slate-950 px-2.5 text-[11px] text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.status === 'open' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleAdminStatus(item, 'reviewing')}
                              className="rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-50"
                            >
                              İnceleniyor
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAdminStatus(item, 'resolved')}
                            className="rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-50"
                          >
                            {item.status === 'resolved' ? 'Notu Kaydet' : 'Çözüldü İşaretle'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAdminDelete(item)}
                            className="ml-auto rounded-lg border border-rose-500/35 bg-rose-950/50 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-900/60 disabled:opacity-50"
                          >
                            Sil
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
