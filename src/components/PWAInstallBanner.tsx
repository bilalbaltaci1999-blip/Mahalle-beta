import React, { useCallback, useEffect, useState } from 'react';
import { Download, Share, X, WifiOff, Sparkles, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  APP_VERSION,
  CHANGELOG_RELEASES,
  CHANGELOG_STORAGE_KEY,
  ChangelogRelease,
} from '../game/changelog';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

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

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const syncPrompt = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      const standaloneNow =
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as unknown as { standalone?: boolean }).standalone === true;
      if (standaloneNow) setIsInstalled(true);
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
    install,
  };
}

export function useChangelogModal() {
  const [pendingUpdate, setPendingUpdate] = useState<ChangelogRelease | null>(() => {
    const win = typeof window !== 'undefined' ? (window as unknown as { __mahalleUpdatePending?: boolean }) : null;
    if (win?.__mahalleUpdatePending) {
      return {
        ...CHANGELOG_RELEASES[0],
        dateLabel: 'Canlı Güncelleme Hazır',
      };
    }
    return null;
  });

  const [open, setOpen] = useState<boolean>(() => {
    try {
      const win = window as unknown as { __mahalleUpdatePending?: boolean };
      if (win.__mahalleUpdatePending) return true;
      const seen = localStorage.getItem(CHANGELOG_STORAGE_KEY);
      const justUpdated = localStorage.getItem('mahalle_krali_just_updated') === '1';
      if (justUpdated) {
        localStorage.removeItem('mahalle_krali_just_updated');
        return true;
      }
      return seen !== APP_VERSION;
    } catch {
      return false;
    }
  });

  const checkRemoteVersion = useCallback(async (forceOpenIfSame = false) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<ChangelogRelease>;
      if (data && typeof data.version === 'string' && data.version !== APP_VERSION) {
        const release: ChangelogRelease = {
          version: data.version,
          dateLabel: data.dateLabel ?? 'Yeni Güncelleme Hazır',
          title: data.title ?? 'Yeni Sürüm Yayınlandı',
          highlights:
            Array.isArray(data.highlights) && data.highlights.length > 0
              ? data.highlights
              : CHANGELOG_RELEASES[0].highlights,
        };
        setPendingUpdate(release);
        setOpen(true);
      } else if (forceOpenIfSame) {
        setPendingUpdate((prev) => prev ?? CHANGELOG_RELEASES[0]);
        setOpen(true);
      }
    } catch {
      if (forceOpenIfSame) {
        setPendingUpdate((prev) => prev ?? CHANGELOG_RELEASES[0]);
        setOpen(true);
      }
    }
  }, []);

  useEffect(() => {
    const onSwUpdate = () => {
      void checkRemoteVersion(true);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkRemoteVersion(false);
      }
    };
    const onFocusOrOnline = () => {
      void checkRemoteVersion(false);
    };

    const bootTimer = window.setTimeout(() => void checkRemoteVersion(false), 4500);
    const interval = window.setInterval(() => void checkRemoteVersion(false), 35 * 1000);
    window.addEventListener('mahalle:update-available', onSwUpdate);
    window.addEventListener('focus', onFocusOrOnline);
    window.addEventListener('online', onFocusOrOnline);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearTimeout(bootTimer);
      window.clearInterval(interval);
      window.removeEventListener('mahalle:update-available', onSwUpdate);
      window.removeEventListener('focus', onFocusOrOnline);
      window.removeEventListener('online', onFocusOrOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkRemoteVersion]);

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(CHANGELOG_STORAGE_KEY, APP_VERSION);
      localStorage.removeItem('mahalle_krali_just_updated');
    } catch {
      // Ignore storage error
    }
  };

  const applyPendingUpdate = async () => {
    try {
      localStorage.setItem('mahalle_krali_just_updated', '1');
    } catch {
      // Ignore storage error
    }
    const win = window as unknown as { __applyMahalleUpdate?: () => Promise<void> };
    if (typeof win.__applyMahalleUpdate === 'function') {
      try {
        await win.__applyMahalleUpdate();
      } catch {
        // Fallback to manual reload
      }
    }
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        await reg?.update();
      } catch {
        // Ignore
      }
    }
    window.location.reload();
  };

  return {
    changelogOpen: open,
    pendingUpdate,
    openChangelog: () => setOpen(true),
    dismissChangelog: dismiss,
    applyPendingUpdate,
  };
}

export const ChangelogModal: React.FC<{
  open: boolean;
  pendingUpdate?: ChangelogRelease | null;
  onApplyUpdate?: () => void;
  onClose: () => void;
}> = ({ open, pendingUpdate, onApplyUpdate, onClose }) => {
  const [showHistory, setShowHistory] = useState(false);
  if (!open) return null;
  const activeRelease = pendingUpdate ?? CHANGELOG_RELEASES[0];
  const isLiveUpdate = Boolean(pendingUpdate);
  const pastReleases = CHANGELOG_RELEASES.slice(1);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/84 p-4">
      <div className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-2xl border border-amber-400/45 bg-slate-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              {isLiveUpdate ? <RefreshCw className="h-5 w-5 animate-spin" /> : <Sparkles className="h-5 w-5" />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
                  {isLiveUpdate ? 'YENİ GÜNCELLEME GELDİ!' : 'NELER EKLENDİ?'}
                </h2>
                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 font-mono-num text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                  v{activeRelease.version}
                </span>
              </div>
              <p className="text-[11px] text-slate-300">{activeRelease.title}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-2.5">
          {isLiveUpdate && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Oyuna yeni bir sürüm yüklendi. Aşağıdaki yenilikleri hemen aktifleştirmek için güncelleme butonuna basabilirsin.
            </div>
          )}

          {activeRelease.highlights.map((item) => (
            <div
              key={item.category}
              className="flex items-start gap-3 rounded-xl border border-white/10 bg-slate-900/70 p-3"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <div>
                <div className="text-xs font-bold text-amber-300">{item.category}</div>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-200">{item.text}</p>
              </div>
            </div>
          ))}

          {!isLiveUpdate && pastReleases.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="w-full rounded-xl border border-white/10 bg-slate-900/60 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white transition-colors"
              >
                {showHistory ? 'Önceki Sürümleri Gizle' : `Önceki Güncellemeleri Gör (${pastReleases.length})`}
              </button>

              {showHistory && (
                <div className="mt-2.5 space-y-3">
                  {pastReleases.map((rel) => (
                    <div key={rel.version} className="rounded-xl border border-white/10 bg-slate-900/45 p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-1.5">
                        <span className="text-xs font-bold text-white">{rel.title}</span>
                        <span className="font-mono-num text-[10px] font-bold text-slate-400 whitespace-nowrap">
                          v{rel.version}
                        </span>
                      </div>
                      <ul className="space-y-1.5">
                        {rel.highlights.map((h) => (
                          <li key={h.category} className="text-[11px] leading-relaxed text-slate-300">
                            <span className="font-semibold text-amber-200">{h.category}:</span> {h.text}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-white/10 p-4 bg-slate-900/40 flex flex-col sm:flex-row gap-2">
          {isLiveUpdate && onApplyUpdate ? (
            <>
              <button
                type="button"
                onClick={onApplyUpdate}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 text-sm font-extrabold text-slate-950 transition-colors whitespace-nowrap"
              >
                <RefreshCw className="h-4 w-4" />
                Güncellemeyi Yükle ve Oyuna Dön
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-white/15 bg-slate-900 hover:bg-slate-800 px-4 text-xs font-semibold text-slate-300 whitespace-nowrap"
              >
                Sonra
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-sm font-extrabold text-slate-950 transition-colors"
            >
              Harika, Oyuna Geç!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-950/75 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/80 whitespace-nowrap"
      >
        <Download className="h-3.5 w-3.5 text-emerald-400" /> Ana Ekrana Kur
      </button>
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
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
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
