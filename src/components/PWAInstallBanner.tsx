import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Download,
  Share,
  X,
  WifiOff,
  Sparkles,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  History,
  Layers,
  Wrench,
  Zap,
  ArrowRight,
  Clock,
} from 'lucide-react';
import {
  APP_VERSION,
  CHANGELOG_RELEASES,
  CHANGELOG_STORAGE_KEY,
  ChangelogRelease,
  ChangelogTag,
  MAINTENANCE_LOCK,
  MaintenanceState,
  PREVIOUS_VERSION_STORAGE_KEY,
} from '../game/changelog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type UpdateCheckResult = 'update_found' | 'up_to_date' | 'maintenance' | 'offline' | 'error';

function compareVersionStrings(remote: string, local: string): number {
  const parse = (value: string) =>
    value.trim().replace(/^v/i, '').split(/[.+-]/).slice(0, 3).map((part) => {
      const match = part.match(/^\d+/);
      return match ? Number(match[0]) : 0;
    });
  const a = parse(remote);
  const b = parse(local);
  for (let i = 0; i < 3; i += 1) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference > 0 ? 1 : -1;
  }
  return 0;
}


const AUTO_UPDATE_ATTEMPT_STORAGE_KEY = 'mahalle_krali_auto_update_attempt';

let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptSubscribers = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptSubscribers.forEach((cb) => cb());
  });
  window.addEventListener('appinstalled', () => {
    sharedDeferredPrompt = null;
    promptSubscribers.forEach((cb) => cb());
  });
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    const checkInstalled = () =>
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;

    setIsInstalled(checkInstalled());

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    const syncPrompt = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      if (checkInstalled()) setIsInstalled(true);
    };

    const handleAppInstalled = () => {
      sharedDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    promptSubscribers.add(syncPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    syncPrompt();

    return () => {
      promptSubscribers.delete(syncPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    const targetPrompt = deferredPrompt ?? sharedDeferredPrompt;
    if (!targetPrompt) return false;
    await targetPrompt.prompt();
    const { outcome } = await targetPrompt.userChoice;
    if (outcome === 'accepted') {
      sharedDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
      promptSubscribers.forEach((cb) => cb());
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    isAndroid,
    install,
  };
}

export function useChangelogModal(options?: { onBeforeAutoRouteUpdate?: () => void }) {
  const onBeforeAutoRouteRef = useRef(options?.onBeforeAutoRouteUpdate);
  onBeforeAutoRouteRef.current = options?.onBeforeAutoRouteUpdate;

  const [previousVersion, setPreviousVersion] = useState<string | null>(() => {
    try {
      const storedPrev = localStorage.getItem(PREVIOUS_VERSION_STORAGE_KEY);
      if (storedPrev && storedPrev !== APP_VERSION) return storedPrev;
      const seen = localStorage.getItem(CHANGELOG_STORAGE_KEY);
      if (seen && seen !== APP_VERSION) return seen;
      return null;
    } catch {
      return null;
    }
  });

  const [justUpdated, setJustUpdated] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mahalle_krali_just_updated') === '1';
    } catch {
      return false;
    }
  });

  const [pendingUpdate, setPendingUpdate] = useState<ChangelogRelease | null>(null);
  const [autoUpdateBlocked, setAutoUpdateBlocked] = useState(false);
  const pendingUpdateKeyRef = useRef<string | null>(null);

  const [open, setOpen] = useState<boolean>(() => {
    try {
      const seen = localStorage.getItem(CHANGELOG_STORAGE_KEY);
      const updatedFlag = localStorage.getItem('mahalle_krali_just_updated') === '1';
      if (updatedFlag) {
        localStorage.removeItem('mahalle_krali_just_updated');
        return true;
      }
      return seen !== APP_VERSION;
    } catch {
      return false;
    }
  });

  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [lastCheckResult, setLastCheckResult] = useState<UpdateCheckResult | null>(null);
  const [lastCheckedAt, setLastCheckedAt] = useState<string | null>(null);
  const [maintenance, setMaintenance] = useState<MaintenanceState | null>(() =>
    MAINTENANCE_LOCK
      ? {
          enabled: true,
          title: 'Kısa Süreli Bakım Çalışması',
          message:
            'Oyunumuzu daha iyi ve sorunsuz hale getirmek için bakım yapıyoruz. Kayıtların tamamen güvende, çalışma bittiğinde otomatik olarak devam edebilirsin.',
          estimatedEnd: null,
        }
      : null
  );
  const [maintenanceStatusText, setMaintenanceStatusText] = useState<string | null>(null);
  const notifiedVersionRef = useRef<string | null>(null);
  const wasInMaintenanceRef = useRef<boolean>(MAINTENANCE_LOCK);

  const checkRemoteVersion = useCallback(
    async (manual = false): Promise<UpdateCheckResult> => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        if (manual) setLastCheckResult('offline');
        return 'offline';
      }
      if (manual) setIsCheckingUpdate(true);

      try {
        const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
        const nowLabel = new Date().toLocaleTimeString('tr-TR', {
          hour: '2-digit',
          minute: '2-digit',
        });
        setLastCheckedAt(nowLabel);

        if (!res.ok) {
          if (manual) setLastCheckResult('error');
          return 'error';
        }

        const data = (await res.json()) as Partial<ChangelogRelease> & {
          buildId?: string;
        };

        // Highest priority: Maintenance lock routes EVERY incoming or active player to Bakım Ekranı
        if (MAINTENANCE_LOCK || data?.maintenance?.enabled === true) {
          const nextMaint: MaintenanceState = {
            enabled: true,
            title: data?.maintenance?.title ?? 'Kısa Süreli Bakım Çalışması',
            message:
              data?.maintenance?.message ??
              'Oyunumuzu daha iyi ve sorunsuz hale getirmek için bakım yapıyoruz. Kayıtların tamamen güvende, çalışma bittiğinde otomatik olarak devam edebilirsin.',
            estimatedEnd: data?.maintenance?.estimatedEnd ?? null,
          };
          if (!wasInMaintenanceRef.current) {
            wasInMaintenanceRef.current = true;
            onBeforeAutoRouteRef.current?.();
          }
          setMaintenance(nextMaint);
          setLastCheckResult('maintenance');
          if (manual) {
            setMaintenanceStatusText('Bakım çalışması hâlâ devam ediyor.');
          } else {
            setMaintenanceStatusText(null);
          }
          return 'maintenance';
        }

        // Maintenance ended — automatically unlock everyone back into the game
        if (wasInMaintenanceRef.current) {
          wasInMaintenanceRef.current = false;
          setMaintenance(null);
          setMaintenanceStatusText(null);
        }

        const localBuildId = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : 'dev';
        const remoteVersionComparison =
          typeof data?.version === 'string'
            ? compareVersionStrings(data.version, APP_VERSION)
            : 0;
        // Ignore an older/cached version.json: it must never trigger an update loop.
        const remoteVersionChanged = remoteVersionComparison > 0;
        const remoteBuildChanged =
          remoteVersionComparison === 0 &&
          localBuildId !== 'dev' &&
          typeof data?.buildId === 'string' &&
          data.buildId.length > 0 &&
          data.buildId !== localBuildId;

        if (remoteVersionChanged || remoteBuildChanged) {
          const updateKey = `${data.version ?? APP_VERSION}:${data.buildId ?? ''}`;
          pendingUpdateKeyRef.current = updateKey;
          let attemptedSameUpdate = false;
          try {
            attemptedSameUpdate = localStorage.getItem(AUTO_UPDATE_ATTEMPT_STORAGE_KEY) === updateKey;
          } catch {
            // Storage may be unavailable in private browsing; continue without the loop guard.
          }
          setAutoUpdateBlocked(attemptedSameUpdate);
          const release: ChangelogRelease = {
            version: typeof data.version === 'string' ? data.version : APP_VERSION,
            dateLabel: data.dateLabel ?? 'Yeni Yayın',
            title: data.title ?? 'Otomatik Güncelleme Hazır',
            summary: data.summary ?? CHANGELOG_RELEASES[0].summary,
            highlights:
              Array.isArray(data.highlights) && data.highlights.length > 0
                ? data.highlights
                : CHANGELOG_RELEASES[0].highlights,
          };
          setPendingUpdate(release);
          setLastCheckResult('update_found');

          if (manual || notifiedVersionRef.current !== updateKey) {
            notifiedVersionRef.current = updateKey;
            onBeforeAutoRouteRef.current?.();
            setOpen(true);
          }
          return 'update_found';
        }

        pendingUpdateKeyRef.current = null;
        setAutoUpdateBlocked(false);
        try {
          localStorage.removeItem(AUTO_UPDATE_ATTEMPT_STORAGE_KEY);
        } catch {
          // Ignore storage errors.
        }
        if (manual) setLastCheckResult('up_to_date');
        return 'up_to_date';
      } catch {
        if (manual) {
          setLastCheckResult('error');
          if (wasInMaintenanceRef.current) {
            setMaintenanceStatusText('Bağlantı kontrol edilemedi. Biraz sonra tekrar dene.');
          }
        }
        return 'error';
      } finally {
        if (manual) setIsCheckingUpdate(false);
      }
    },
    []
  );

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkRemoteVersion(false);
      }
    };
    const onFocusOrOnline = () => {
      void checkRemoteVersion(false);
    };

    // Immediate check on entry so anyone joining during maintenance or update lands on the proper screen
    void checkRemoteVersion(false);
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string; type?: string } }).connection;
    const isCellularOrSaver = Boolean(
      conn?.saveData ||
        conn?.type === 'cellular' ||
        conn?.effectiveType === '2g' ||
        conn?.effectiveType === 'slow-2g' ||
        conn?.effectiveType === '3g'
    );
    const pollMs = isCellularOrSaver ? 5 * 60 * 1000 : 2 * 60 * 1000;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' || wasInMaintenanceRef.current) {
        void checkRemoteVersion(false);
      }
    }, pollMs);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkRemoteVersion]);

  const dismiss = () => {
    setOpen(false);
    setJustUpdated(false);
    try {
      localStorage.setItem(CHANGELOG_STORAGE_KEY, APP_VERSION);
      localStorage.removeItem('mahalle_krali_just_updated');
      localStorage.removeItem(PREVIOUS_VERSION_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    setPreviousVersion(null);
  };

  const applyPendingUpdate = async () => {
    onBeforeAutoRouteRef.current?.();
    try {
      if (pendingUpdateKeyRef.current) {
        localStorage.setItem(AUTO_UPDATE_ATTEMPT_STORAGE_KEY, pendingUpdateKeyRef.current);
      }
    } catch {
      // Ignore storage errors; update can still proceed.
    }
    try {
      localStorage.setItem('mahalle_krali_just_updated', '1');
      localStorage.setItem(PREVIOUS_VERSION_STORAGE_KEY, APP_VERSION);
    } catch {
      // Ignore storage error
    }

    if ('serviceWorker' in navigator) {
      try {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations.map(async (reg) => {
            try {
              await reg.unregister();
            } catch {
              // Ignore unregister errors
            }
          })
        );
      } catch {
        // Ignore
      }
    }

    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      try {
        const keys = await caches.keys();
        await Promise.all(keys.map((key) => caches.delete(key)));
      } catch {
        // Ignore
      }
    }

    try {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('_u', Date.now().toString(36));
      window.location.replace(nextUrl.toString());
    } catch {
      window.location.reload();
    }
  };

  return {
    changelogOpen: open,
    pendingUpdate,
    autoUpdateBlocked,
    previousVersion,
    justUpdated,
    maintenance,
    maintenanceStatusText,
    isCheckingUpdate,
    lastCheckResult,
    lastCheckedAt,
    openChangelog: () => setOpen(true),
    dismissChangelog: dismiss,
    applyPendingUpdate,
    checkForUpdatesNow: () => checkRemoteVersion(true),
  };
}

function renderHighlightTag(tag?: ChangelogTag) {
  if (tag === 'yeni') {
    return (
      <span className="rounded bg-emerald-500/20 border border-emerald-400/35 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-emerald-300 uppercase">
        YENİ
      </span>
    );
  }
  if (tag === 'duzeltme') {
    return (
      <span className="rounded bg-sky-500/20 border border-sky-400/35 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-sky-300 uppercase">
        DÜZELTME
      </span>
    );
  }
  return (
    <span className="rounded bg-amber-500/20 border border-amber-400/35 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-amber-300 uppercase">
      İYİLEŞTİRME
    </span>
  );
}

function renderHighlightIcon(tag?: ChangelogTag) {
  if (tag === 'yeni') return <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />;
  if (tag === 'duzeltme') return <Wrench className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />;
  return <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />;
}

export const ChangelogModal: React.FC<{
  open: boolean;
  pendingUpdate?: ChangelogRelease | null;
  autoUpdateBlocked?: boolean;
  previousVersion?: string | null;
  justUpdated?: boolean;
  inActiveRun?: boolean;
  isCheckingUpdate?: boolean;
  lastCheckResult?: UpdateCheckResult | null;
  lastCheckedAt?: string | null;
  onCheckUpdates?: () => void;
  onApplyUpdate?: () => Promise<void> | void;
  onClose: () => void;
}> = ({
  open,
  pendingUpdate,
  autoUpdateBlocked = false,
  previousVersion,
  justUpdated = false,
  inActiveRun = false,
  isCheckingUpdate = false,
  lastCheckResult = null,
  lastCheckedAt = null,
  onCheckUpdates,
  onApplyUpdate,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'current' | 'history'>('current');
  const [expandedVersion, setExpandedVersion] = useState<string | null>(CHANGELOG_RELEASES[0]?.version ?? null);
  const [installingStage, setInstallingStage] = useState<number>(0); // 0 idle, 1 saving, 2 applying
  const [countdownSec, setCountdownSec] = useState<number>(3);
  const autoInstallTriggeredRef = useRef(false);

  const isLiveUpdate = Boolean(pendingUpdate);
  const isInstalling = installingStage > 0;

  const handleStartInstall = useCallback(async () => {
    if (!onApplyUpdate || autoInstallTriggeredRef.current) return;
    autoInstallTriggeredRef.current = true;
    setInstallingStage(1);
    window.setTimeout(() => setInstallingStage(2), 260);
    await onApplyUpdate();
  }, [onApplyUpdate]);

  useEffect(() => {
    if (open) {
      setActiveTab('current');
      setExpandedVersion(CHANGELOG_RELEASES[0]?.version ?? null);
      setInstallingStage(0);
      setCountdownSec(3);
      autoInstallTriggeredRef.current = false;
    }
  }, [open, pendingUpdate]);

  // Automatic 3-second update installation when a live update arrives (saves progress first)
  useEffect(() => {
    if (!open || !isLiveUpdate || !onApplyUpdate || isInstalling || autoUpdateBlocked) return;
    const timer = window.setInterval(() => {
      setCountdownSec((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void handleStartInstall();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open, isLiveUpdate, onApplyUpdate, isInstalling, autoUpdateBlocked, handleStartInstall]);

  if (!open) return null;

  const activeRelease = pendingUpdate ?? CHANGELOG_RELEASES[0];

  return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/94 p-2.5 sm:p-4 safe-top safe-bottom safe-left safe-right">
      <div className="w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl border border-amber-400/40 bg-slate-950 shadow-2xl overflow-hidden">
        {/* COMPACT HEADER — Always fits cleanly in one viewport */}
        <div className="shrink-0 flex items-center justify-between gap-2.5 border-b border-white/10 bg-slate-900/95 px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                isLiveUpdate
                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-300'
                  : 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
              }`}
            >
              {isLiveUpdate ? (
                <RefreshCw className={`h-4 w-4 ${isInstalling ? 'animate-spin' : ''}`} />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-white leading-none truncate">
                  {isLiveUpdate
                    ? 'YENİ GÜNCELLEME'
                    : justUpdated
                      ? 'GÜNCELLENDİ'
                      : 'SÜRÜM BİLGİSİ'}
                </h2>
                {isLiveUpdate ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300 whitespace-nowrap">
                    v{APP_VERSION} <ArrowRight className="h-2.5 w-2.5" /> v{activeRelease.version}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                    v{activeRelease.version}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300 truncate">{activeRelease.title}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {onCheckUpdates && !isInstalling && !isLiveUpdate && (
              <button
                type="button"
                onClick={onCheckUpdates}
                disabled={isCheckingUpdate}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-slate-800 hover:bg-slate-700 disabled:opacity-60 px-2.5 text-[11px] font-semibold text-slate-100"
              >
                <RefreshCw className={`h-3 w-3 text-amber-400 ${isCheckingUpdate ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{isCheckingUpdate ? 'Kontrol' : 'Denetle'}</span>
              </button>
            )}
            {!isInstalling && !isLiveUpdate && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Kapat"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* SLIM STATUS + TAB STRIP */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-900/55 px-4 py-2 sm:px-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-300 min-w-0">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {isLiveUpdate
                ? 'İlerlemen kaydedildi, güncelleme otomatik kuruluyor.'
                : previousVersion
                  ? `v${previousVersion} → v${APP_VERSION} · Tüm ilerlemen korundu.`
                  : 'Otomatik güncelleme açık · Kayıtların güvende.'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(lastCheckResult || lastCheckedAt) && !isLiveUpdate && (
              <span className="hidden md:inline-flex items-center gap-1 text-[10px] text-slate-400 whitespace-nowrap">
                <Clock className="h-3 w-3" />
                {lastCheckResult === 'up_to_date' && 'Güncel'}
                {lastCheckResult === 'update_found' && 'Güncelleme var'}
                {lastCheckResult === 'maintenance' && 'Bakım'}
                {lastCheckResult === 'offline' && 'Çevrimdışı'}
                {lastCheckResult === 'error' && 'Hata'}
                {lastCheckedAt ? ` · ${lastCheckedAt}` : ''}
              </span>
            )}
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-slate-950 p-0.5">
              <button
                type="button"
                onClick={() => setActiveTab('current')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  activeTab === 'current'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="h-3 w-3" />
                Güncel
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  activeTab === 'history'
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="h-3 w-3" />
                Geçmiş ({CHANGELOG_RELEASES.length})
              </button>
            </div>
          </div>
        </div>

        {/* COMPACT BODY — Fits cleanly on desktop & landscape mobile */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5 sm:py-3.5 space-y-2.5">
          {activeTab === 'current' ? (
            <>
              {activeRelease.summary && (
                <p className="rounded-xl border border-white/10 bg-slate-900/75 px-3.5 py-2 text-[11px] sm:text-xs leading-snug text-slate-200 line-clamp-2">
                  {activeRelease.summary}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeRelease.highlights.slice(0, 6).map((item) => (
                  <div
                    key={item.category}
                    className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2.5 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {renderHighlightIcon(item.tag)}
                        <span className="text-xs font-bold text-white truncate">{item.category}</span>
                      </div>
                      <div className="shrink-0">{renderHighlightTag(item.tag)}</div>
                    </div>
                    <p className="pl-5 text-[11px] leading-snug text-slate-300 line-clamp-2">
                      {item.text}
                    </p>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              {CHANGELOG_RELEASES.map((rel, idx) => {
                const isExpanded = expandedVersion === rel.version;
                return (
                  <div
                    key={rel.version}
                    className={`rounded-xl border overflow-hidden ${
                      idx === 0
                        ? 'border-amber-400/35 bg-slate-900/90'
                        : 'border-white/10 bg-slate-900/55'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedVersion(isExpanded ? null : rel.version)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-white/5 transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 rounded bg-emerald-500/20 border border-emerald-400/30 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
                          v{rel.version}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">{rel.title}</span>
                      </div>
                      <span className="shrink-0 text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                        {rel.dateLabel}
                      </span>
                    </button>

                    {isExpanded && (
                      <div className="border-t border-white/10 px-3 py-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5 bg-slate-950/50">
                        {rel.highlights.map((h) => (
                          <div key={h.category} className="text-[11px] leading-snug text-slate-300">
                            <span className="font-bold text-amber-300">{h.category}:</span>{' '}
                            <span className="line-clamp-2">{h.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* COMPACT FOOTER / AUTO-UPDATE PROGRESS */}
        <div className="shrink-0 border-t border-white/10 bg-slate-900/85 px-4 py-2.5 sm:px-5">
          {isInstalling ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-300">
                <span className="inline-flex items-center gap-2">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  {installingStage === 1
                    ? 'İlerleme ve konum kaydediliyor...'
                    : `v${activeRelease.version} kuruluyor...`}
                </span>
                <span className="font-mono-num">{installingStage === 1 ? '45%' : '92%'}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-300"
                  style={{ width: installingStage === 1 ? '45%' : '92%' }}
                />
              </div>
            </div>
          ) : isLiveUpdate && onApplyUpdate ? (
            <div className="space-y-2">
              {autoUpdateBlocked ? (
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
                  Aynı güncelleme denemesi sonuç vermedi. Sürekli yeniden yüklenmeyi önlemek için otomatik tekrar durduruldu. Yayının hazır olduğundan eminsen aşağıdan bir kez elle deneyebilirsin.
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between text-[11px] font-semibold text-amber-200">
                    <span>{countdownSec} sn içinde otomatik kurulup kaldığın yerden devam edecek</span>
                    <span className="font-mono-num text-amber-400">v{activeRelease.version}</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-700"
                      style={{ width: `${((3 - countdownSec) / 3) * 100}%` }}
                    />
                  </div>
                </>
              )}
              <button
                type="button"
                onClick={() => void handleStartInstall()}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 text-xs sm:text-sm font-extrabold text-slate-950 transition-colors"
              >
                <RefreshCw className="h-4 w-4" />
                {autoUpdateBlocked ? 'Bir Kez Daha Dene' : `Hemen Güncelle (v${activeRelease.version})`}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">v{APP_VERSION} · Otomatik güncelleme açık</span>
              </span>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-xl bg-amber-500 hover:bg-amber-400 px-5 text-xs sm:text-sm font-extrabold text-slate-950 transition-colors whitespace-nowrap"
              >
                {inActiveRun ? 'Kaldığım Yerden Devam Et' : 'Oyuna Geç'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/75 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/80 whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 text-emerald-400" />{' '}
        {isAndroid ? "Android'e Kur" : 'Ana Ekrana Kur'}
      </button>
    );
  }

  if (isAndroid) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowAndroidGuide(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/70 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/80 whitespace-nowrap"
        >
          <Download className="h-3.5 w-3.5 text-emerald-400" /> Android&apos;e Ekle
        </button>

        {showAndroidGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-emerald-400/30 bg-slate-900 p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-white">
                  Android Telefona / Tablete Kur
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAndroidGuide(false)}
                  aria-label="Kapat"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                <li>1. Chrome sağ üstteki <strong>⋮ (Üç Nokta)</strong> menüsüne dokun.</li>
                <li>2. <strong>Uygulamayı yükle</strong> veya <strong>Ana ekrana ekle</strong> seçeneğini seç.</li>
                <li>3. Onayla; oyun tam ekran Android uygulaması gibi açılır ve çevrimdışı çalışır.</li>
              </ol>
              <p className="mt-3 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
                Instagram / WhatsApp içinden açtıysan önce sağ üst menüden <strong>Chrome&apos;da aç</strong> seçeneğini kullan.
              </p>
              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                className="mt-4 w-full min-h-[40px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-sky-400/35 bg-sky-950/70 px-3.5 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-900/80 whitespace-nowrap"
        >
          <Share className="h-3.5 w-3.5 text-sky-400" /> iPhone&apos;a Ekle
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-white">
                  iPhone Ana Ekranına Ekle
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Kapat"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-xs leading-relaxed text-slate-300">
                <li>1. Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokun.</li>
                <li>2. Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğine dokun.</li>
                <li>3. Sağ üstten <strong>Ekle</strong>&apos;ye bas; oyun tam ekran uygulama gibi açılır.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full min-h-[40px] rounded-xl bg-amber-500 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                Anladım
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl border border-amber-400/40 bg-slate-950/90 px-3 py-1.5 text-xs font-medium text-amber-300 shadow-lg safe-bottom">
      <WifiOff className="h-3.5 w-3.5" />
      Çevrimdışı Mod — Yerel önbellek aktif
    </div>
  );
};
