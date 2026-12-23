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

const STATUS_META: Record<ReportStatus, { label: string; textCls: string }> = {
  open: {
    label: 'Açık',
    textCls: 'text-[#7A4B08]',
  },
  reviewing: {
    label: 'İnceleniyor',
    textCls: 'text-[#134D5C]',
  },
  resolved: {
    label: 'Çözüldü',
    textCls: 'text-[#124F38]',
  },
};

const Rivets: React.FC<{ color?: 'dark' | 'cream' | 'brass' }> = ({ color = 'dark' }) => {
  const cls =
    color === 'cream'
      ? 'bg-[#C8BEAA] border-[#0C2F38]'
      : color === 'brass'
      ? 'bg-[#8A671A] border-[#423008]'
      : 'bg-[#7A6B54] border-[#3B3022]';
  return (
    <>
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] left-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute top-[5px] right-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] left-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute bottom-[5px] right-[5px] h-[5px] w-[5px] rounded-full border ${cls}`}
      />
    </>
  );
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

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
        prev.map((r) =>
          r.id === item.id ? { ...r, status: nextStatus, adminNote: note.trim().slice(0, 400) } : r
        )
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
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0E0A07]/85 px-3 py-9 sm:p-6 safe-top safe-bottom safe-left safe-right"
      role="dialog"
      aria-modal="true"
      aria-labelledby="support-enamel-title"
    >
      <div className="relative flex max-h-[88dvh] w-full max-w-[760px] flex-col rounded-[12px] border-[4px] border-[#8A2B20] bg-[#CFC1A7] shadow-[0_24px_56px_rgba(0,0,0,0.72),0_0_0_2px_#4C1610]">
        {/* Outer frame rivets */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] left-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6px] right-[6px] z-10 h-[7px] w-[7px] rounded-full border border-[#42130D] bg-[#B7AD9B]"
        />

        {/* Floating Antique Brass Header Plaque */}
        <div className="pointer-events-none absolute -top-[33px] left-1/2 z-20 -translate-x-1/2">
          <div className="relative flex flex-col items-center rounded-[10px] border-[3px] border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] px-6 sm:px-8 py-1 shadow-[0_4px_0_#4A360A,0_10px_20px_rgba(0,0,0,0.4)]">
            <Rivets color="brass" />
            <span className="font-display text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#453208] leading-tight">
              Mahalle Simülatör
            </span>
            <div className="flex items-center gap-2 whitespace-nowrap">
              <LifeBuoy className="h-5 w-5 text-[#211A10] stroke-[2.7]" />
              <h2
                id="support-enamel-title"
                className="font-display text-xl sm:text-[28px] font-extrabold leading-none tracking-wider text-[#211A10]"
              >
                DESTEK &amp; HATA
              </h2>
            </div>
          </div>
        </div>

        {/* Inner Matte Aged-Parchment Panel */}
        <div className="flex min-h-0 flex-1 flex-col rounded-[8px] border-[2px] border-[#A63D2F] bg-[linear-gradient(180deg,#D8CCB2_0%,#CBBBA0_100%)] px-3.5 sm:px-6 pt-9 sm:pt-11 pb-4 shadow-[inset_0_2px_12px_rgba(62,42,16,0.18)]">
          {/* Tabs + Google Auth Strip */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTab('report')}
                className={`relative min-h-[38px] rounded-[7px] border-[2.5px] px-3.5 font-display text-base font-extrabold tracking-wide transition-transform active:translate-y-[1px] ${
                  tab === 'report'
                    ? 'border-[#4A360A] bg-[#D9AE3A] text-[#211A10] shadow-[0_2px_0_#4A360A]'
                    : 'border-[#8A2B20] bg-[#DFD3BA] text-[#2B2118] hover:bg-[#E7DCC6]'
                }`}
              >
                BİLDİR
              </button>
              <button
                type="button"
                onClick={() => setTab('cloud')}
                className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2.5px] px-3 font-display text-base font-extrabold tracking-wide transition-transform active:translate-y-[1px] ${
                  tab === 'cloud'
                    ? 'border-[#4A360A] bg-[#D9AE3A] text-[#211A10] shadow-[0_2px_0_#4A360A]'
                    : 'border-[#8A2B20] bg-[#DFD3BA] text-[#2B2118] hover:bg-[#E7DCC6]'
                }`}
              >
                <Cloud className="h-3.5 w-3.5" />
                KAYITLARIM
              </button>
              {admin && (
                <button
                  type="button"
                  onClick={() => setTab('admin')}
                  className={`relative inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border-[2.5px] px-3 font-display text-base font-extrabold tracking-wide transition-transform active:translate-y-[1px] ${
                    tab === 'admin'
                      ? 'border-[#0E3640] bg-[#1A5463] text-[#EFE8DA] shadow-[0_2px_0_#0B2C34]'
                      : 'border-[#0E3640] bg-[#C5D6D8] text-[#0E3640] hover:bg-[#B8CDD0]'
                  }`}
                >
                  <Inbox className="h-3.5 w-3.5" />
                  YÖNETİM
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {user ? (
                <>
                  <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-bold text-[#124F38] max-w-[165px] truncate">
                    <Cloud className="h-3.5 w-3.5 shrink-0" />
                    {user.email}
                  </span>
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleSignOut()}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-[7px] border-[2px] border-[#8A2B20] bg-[#DFD3BA] px-2.5 text-[11px] font-extrabold text-[#6E2118] hover:bg-[#E7DCC6] disabled:opacity-50"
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
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#0E3640] bg-[#1A5463] px-3 text-[11px] font-extrabold text-[#EFE8DA] shadow-[0_2px_0_#0B2C34] hover:bg-[#216678] disabled:opacity-50"
                >
                  {authBusy ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <LogIn className="h-3 w-3" />
                  )}
                  Google Bağla
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Inner Sheet */}
          <div className="flex-1 overflow-y-auto rounded-[9px] border-[1.5px] border-[#AF9C79] bg-[#D6C9AF] px-3 sm:px-4 py-3 space-y-3 shadow-[inset_0_1px_6px_rgba(62,42,16,0.12)]">
            {cloudNotice && (
              <div className="flex items-center gap-2 rounded-[8px] border-[2px] border-[#2C6B4F] bg-[#BFD4C7] px-3 py-2 text-[11px] font-bold text-[#143E2B]">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{cloudNotice}</span>
              </div>
            )}
            {cloudError && (
              <div className="flex flex-col gap-2 rounded-[8px] border-[2px] border-[#8A2B20] bg-[#DEC0BA] px-3 py-2.5 text-[11px] font-bold text-[#5E1A13]">
                <div className="flex items-start gap-2">
                  <CloudOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">{cloudError}</span>
                </div>
                {canTryRedirect && !user && (
                  <div className="pl-5">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={() => void handleGoogleRedirectSignIn()}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[6px] border-[2px] border-[#0E3640] bg-[#1A5463] px-2.5 text-[10px] font-bold text-[#EFE8DA] hover:bg-[#216678] disabled:opacity-50"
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
                {/* Live Error Shield */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border-[1.5px] border-[#A89674] bg-[#DFD3BA] px-3 py-2">
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    {logs.length === 0 ? (
                      <>
                        <ShieldCheck className="h-4 w-4 shrink-0 text-[#1B5C41]" />
                        <span className="text-[#194A35]">
                          Hata kalkanı aktif — şu ana kadar hata yakalanmadı.
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 shrink-0 text-[#8A4E0B]" />
                        <span className="text-[#5E3507]">
                          {logs.length} canlı hata / takılma kaydı yakalandı.
                        </span>
                      </>
                    )}
                  </div>
                  {logs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => clearRecentErrors()}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-[6px] border border-[#8A2B20] bg-[#CFC1A7] px-2 text-[10px] font-extrabold text-[#6E2118] hover:bg-[#E7DCC6]"
                    >
                      <Trash2 className="h-3 w-3" />
                      Temizle
                    </button>
                  )}
                </div>

                {/* Submitted Report Confirmation */}
                {latestReport && (
                  <div className="rounded-[8px] border-[2px] border-[#2C6B4F] bg-[#C2D4C8] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#143E2B]">
                      <div className="flex items-center gap-2">
                        <Check className="h-4 w-4" />
                        <span>Rapor hazır:</span>
                        <span className="font-mono-num">{latestReport.ticketId}</span>
                      </div>
                      <span className="text-[10px] uppercase tracking-wider">
                        {latestReport.cloudSynced ? 'Bulutta' : 'Cihazda'}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium text-[#1D4A36]">
                      {latestReport.cloudSynced
                        ? 'Rapor bulut destek kutusuna iletildi. İstersen ayrıca kopyalayabilir veya e-posta gönderebilirsin.'
                        : `Rapor cihazına kaydedildi. Buluta göndermek için Google hesabını bağla veya e-posta at (${SUPPORT_EMAIL}).`}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={buildSupportMailtoUrl(latestReport)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#0E3640] bg-[#1A5463] px-3 text-[11px] font-extrabold text-[#EFE8DA] hover:bg-[#216678]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        E-posta ile Gönder
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopy(latestReport)}
                        className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] border-[2px] border-[#4A360A] bg-[#D9AE3A] px-3 text-[11px] font-extrabold text-[#211A10] hover:bg-[#E1B94A]"
                      >
                        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        {copied ? 'Kopyalandı' : 'Kopyala'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Report Form */}
                <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                  <div>
                    <div className="mb-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#544634]">
                      Sorun Kategorisi
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {ALLOWED_REPORT_CATEGORIES.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`min-h-[36px] rounded-[7px] border-[2px] px-2 text-[11px] font-extrabold transition-colors ${
                            category === cat
                              ? 'border-[#4A360A] bg-[#D9AE3A] text-[#211A10] shadow-[0_2px_0_#4A360A]'
                              : 'border-[#A89674] bg-[#C9BBA0] text-[#33291E] hover:bg-[#DFD3BA]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[11px] font-extrabold text-[#382D20]">
                        Ne oldu? (Kısaca yaz)
                      </label>
                      <textarea
                        rows={2}
                        maxLength={1200}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Örn: Garajı açınca ekran kısa süre takıldı..."
                        className="w-full rounded-[8px] border-[2px] border-[#9E8B67] bg-[#E3D9C4] px-3 py-2 text-xs font-medium text-[#211A10] placeholder:text-[#75654D] focus:border-[#8A2B20] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-extrabold text-[#382D20]">
                        İletişim (İsteğe bağlı)
                      </label>
                      <input
                        type="text"
                        maxLength={100}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder={user?.email ?? 'ornek@mail.com'}
                        className="w-full min-h-[40px] rounded-[8px] border-[2px] border-[#9E8B67] bg-[#E3D9C4] px-3 text-xs font-medium text-[#211A10] placeholder:text-[#75654D] focus:border-[#8A2B20] focus:outline-none"
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-2 rounded-[8px] border-[1.5px] border-[#A89674] bg-[#DFD3BA] px-3 py-2 text-[11px] font-semibold text-[#2E2419] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeLogs}
                      onChange={(e) => setIncludeLogs(e.target.checked)}
                      className="h-4 w-4 accent-[#1A5463]"
                    />
                    <span>
                      Yakalanan canlı hata kayıtlarını ve cihaz bilgilerini ekle ({logs.length} kayıt)
                    </span>
                  </label>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="relative flex w-full min-h-[44px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#4A360A] bg-[linear-gradient(180deg,#DFB84A_0%,#C29628_100%)] px-4 font-display text-lg font-extrabold uppercase tracking-wider text-[#211A10] shadow-[0_3px_0_#4A360A] hover:bg-[#E1B94A] disabled:opacity-60"
                  >
                    <Rivets color="brass" />
                    {submitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {user?.emailVerified
                      ? 'BULUTA GÖNDER VE RAPOR OLUŞTUR'
                      : 'DESTEK RAPORU OLUŞTUR (CİHAZ)'}
                  </button>
                </form>

                {/* Recent Local History */}
                {history.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#544634]">
                      Son Kaydedilen Raporlar ({history.length})
                    </div>
                    <div className="space-y-1.5">
                      {history.slice(0, 4).map((rep) => (
                        <div
                          key={rep.ticketId}
                          className="flex items-center justify-between gap-2 rounded-[8px] border-[1.5px] border-[#A89674] bg-[#DFD3BA] px-3 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 font-extrabold text-[#231B13]">
                              <span className="font-mono-num text-[#7A2319]">{rep.ticketId}</span>
                              <span aria-hidden="true" className="text-[#7E6D51]">·</span>
                              <span>{rep.category}</span>
                              {rep.cloudSynced && (
                                <Cloud className="h-3 w-3 shrink-0 text-[#1B5C41]" />
                              )}
                            </div>
                            <div className="truncate font-medium text-[#524331]">{rep.message}</div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {user?.emailVerified && !rep.cloudSynced && (
                              <button
                                type="button"
                                disabled={updatingId === rep.ticketId}
                                onClick={() => void handleManualUpload(rep)}
                                className="rounded-[6px] border-[2px] border-[#0E3640] bg-[#1A5463] px-2.5 py-1 text-[10px] font-extrabold text-[#EFE8DA] hover:bg-[#216678] disabled:opacity-50"
                              >
                                Buluta At
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleCopy(rep)}
                              className="rounded-[6px] border-[2px] border-[#8A2B20] bg-[#CFC1A7] px-2.5 py-1 text-[10px] font-extrabold text-[#231B13] hover:bg-[#E7DCC6]"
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
                  <div className="rounded-[9px] border-[2px] border-[#A89674] bg-[#DFD3BA] p-6 text-center space-y-3">
                    <Cloud className="mx-auto h-9 w-9 text-[#1A5463]" />
                    <p className="text-xs font-semibold text-[#3B3022]">
                      Gönderdiğin raporların durumunu bulutta görmek için Google ile giriş yap.
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={authBusy}
                        onClick={() => void handleGoogleSignIn()}
                        className="inline-flex min-h-[40px] items-center gap-2 rounded-[7px] border-[2px] border-[#0E3640] bg-[#1A5463] px-4 text-xs font-extrabold text-[#EFE8DA] shadow-[0_2px_0_#0B2C34] hover:bg-[#216678] disabled:opacity-50"
                      >
                        {authBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <LogIn className="h-4 w-4" />
                        )}
                        Google ile Giriş Yap
                      </button>
                      {canTryRedirect && (
                        <button
                          type="button"
                          disabled={authBusy}
                          onClick={() => void handleGoogleRedirectSignIn()}
                          className="inline-flex min-h-[40px] items-center gap-2 rounded-[7px] border-[2px] border-[#0E3640] bg-[#C5D6D8] px-3.5 text-xs font-bold text-[#0E3640] hover:bg-[#B8CDD0] disabled:opacity-50"
                        >
                          Yönlendirmeyle Dene
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-extrabold text-[#231B13]">
                        Buluttaki Raporlarım ({myCloudReports.length})
                      </div>
                      <button
                        type="button"
                        disabled={loadingCloud}
                        onClick={() => void loadMyCloud(user.uid)}
                        className="inline-flex min-h-[30px] items-center gap-1 rounded-[6px] border-[2px] border-[#8A2B20] bg-[#DFD3BA] px-2.5 text-[10px] font-extrabold text-[#231B13] hover:bg-[#E7DCC6]"
                      >
                        <RefreshCw className={`h-3 w-3 ${loadingCloud ? 'animate-spin' : ''}`} />
                        Yenile
                      </button>
                    </div>

                    {loadingCloud ? (
                      <div className="py-8 text-center text-xs font-semibold text-[#4D3E2E]">
                        <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1A5463]" />
                        Yükleniyor...
                      </div>
                    ) : myCloudReports.length === 0 ? (
                      <div className="rounded-[8px] border-[1.5px] border-[#A89674] bg-[#DFD3BA] p-5 text-center text-xs font-semibold text-[#544634]">
                        Henüz buluta yüklenmiş bir destek raporun yok.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {myCloudReports.map((item) => {
                          const meta = STATUS_META[item.status];
                          return (
                            <div
                              key={item.id}
                              className="rounded-[8px] border-[2px] border-[#A89674] bg-[#DFD3BA] p-3 space-y-1.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                                <div className="text-[#231B13]">
                                  <span className="font-mono-num text-[#7A2319]">{item.ticketId}</span>{' '}
                                  <span aria-hidden="true" className="text-[#7E6D51]">·</span>{' '}
                                  {item.category}
                                </div>
                                <span className={`text-[11px] font-extrabold ${meta.textCls}`}>
                                  {meta.label}
                                </span>
                              </div>
                              <p className="text-[11px] font-medium text-[#3B3022]">{item.message}</p>
                              {item.adminNote && (
                                <div className="rounded-[6px] border border-[#2C6B4F] bg-[#C2D4C8] px-2.5 py-1.5 text-[10px] font-semibold text-[#143E2B]">
                                  <strong>Destek Notu:</strong> {item.adminNote}
                                </div>
                              )}
                              <div className="text-[10px] font-mono-num text-[#5E4E3B]">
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
                  <div className="text-xs font-extrabold text-[#124F38]">
                    Tüm Bulut Raporları ({adminReports.length})
                  </div>
                  <button
                    type="button"
                    disabled={loadingCloud}
                    onClick={() => void loadAdminCloud()}
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-[6px] border-[2px] border-[#8A2B20] bg-[#DFD3BA] px-2.5 text-[10px] font-extrabold text-[#231B13] hover:bg-[#E7DCC6]"
                  >
                    <RefreshCw className={`h-3 w-3 ${loadingCloud ? 'animate-spin' : ''}`} />
                    Yenile
                  </button>
                </div>

                {loadingCloud ? (
                  <div className="py-8 text-center text-xs font-semibold text-[#4D3E2E]">
                    <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#1A5463]" />
                    Raporlar getiriliyor...
                  </div>
                ) : adminReports.length === 0 ? (
                  <div className="rounded-[8px] border-[1.5px] border-[#A89674] bg-[#DFD3BA] p-5 text-center text-xs font-semibold text-[#544634]">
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
                          className="rounded-[8px] border-[2px] border-[#A89674] bg-[#DFD3BA] p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold">
                            <div className="text-[#231B13]">
                              <span className="font-mono-num text-[#7A2319]">{item.ticketId}</span>{' '}
                              <span aria-hidden="true" className="text-[#7E6D51]">·</span>{' '}
                              {item.category}
                            </div>
                            <span className={`text-[11px] font-extrabold ${meta.textCls}`}>
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-[#2E2419]">{item.message}</p>
                          <div className="text-[10px] font-medium text-[#544634] break-words">
                            {item.ownerEmail} · {item.screen} / {item.graphicsQuality} · v{item.appVersion}
                            <br />
                            {item.deviceInfo}
                          </div>
                          {item.errorLogsSummary && (
                            <pre className="max-h-24 overflow-y-auto whitespace-pre-wrap rounded-[6px] border border-[#9E8B67] bg-[#CBBBA0] p-2 font-mono text-[9px] text-[#2A2016]">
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
                            className="w-full min-h-[34px] rounded-[7px] border-[2px] border-[#9E8B67] bg-[#E3D9C4] px-2.5 text-[11px] font-medium text-[#211A10] placeholder:text-[#75654D] focus:border-[#1A5463] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-1.5">
                            {item.status === 'open' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleAdminStatus(item, 'reviewing')}
                                className="rounded-[6px] border-[2px] border-[#0E3640] bg-[#1A5463] px-2.5 py-1 text-[10px] font-extrabold text-[#EFE8DA] hover:bg-[#216678] disabled:opacity-50"
                              >
                                İnceleniyor
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleAdminStatus(item, 'resolved')}
                              className="rounded-[6px] border-[2px] border-[#1D543C] bg-[#2C6B4F] px-2.5 py-1 text-[10px] font-extrabold text-[#EFE8DA] hover:bg-[#347D5D] disabled:opacity-50"
                            >
                              {item.status === 'resolved' ? 'Notu Kaydet' : 'Çözüldü İşaretle'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleAdminDelete(item)}
                              className="ml-auto rounded-[6px] border-[2px] border-[#4F1711] bg-[#943025] px-2.5 py-1 text-[10px] font-extrabold text-[#EFE7D8] hover:bg-[#A6382C] disabled:opacity-50"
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

          {/* Bottom Close Bar */}
          <div className="mt-3 flex items-center justify-center border-t border-[#B4A280]/80 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="relative inline-flex min-h-[42px] min-w-[150px] items-center justify-center gap-2 rounded-[8px] border-[2.5px] border-[#8A2B20] bg-[#DFD3BA] px-5 font-display text-xl font-extrabold uppercase tracking-wider text-[#231B13] shadow-[0_3px_0_#591B14] transition-transform active:translate-y-[1px] hover:bg-[#E7DCC6]"
            >
              <Rivets color="dark" />
              <X className="h-5 w-5 stroke-[2.6]" />
              <span>KAPAT</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
