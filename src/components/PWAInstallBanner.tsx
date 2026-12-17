import React, { useEffect, useState } from 'react';
import { Download, Share, X, WifiOff, Sparkles, CheckCircle2 } from 'lucide-react';
import {
  APP_VERSION,
  CHANGELOG_RELEASES,
  CHANGELOG_STORAGE_KEY,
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
  const [open, setOpen] = useState<boolean>(() => {
    try {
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

  const dismiss = () => {
    setOpen(false);
    try {
      localStorage.setItem(CHANGELOG_STORAGE_KEY, APP_VERSION);
      localStorage.removeItem('mahalle_krali_just_updated');
    } catch {
      // Ignore storage error
    }
  };

  return {
    changelogOpen: open,
    openChangelog: () => setOpen(true),
    dismissChangelog: dismiss,
  };
}

export const ChangelogModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  if (!open) return null;
  const latest = CHANGELOG_RELEASES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 p-4">
      <div className="w-full max-w-lg max-h-[86vh] flex flex-col rounded-2xl border border-amber-400/35 bg-slate-950 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-amber-500/15 via-slate-900 to-slate-950 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
                  NELER EKLENDİ?
                </h2>
                <span className="rounded-md bg-emerald-500/20 border border-emerald-400/35 px-2 py-0.5 font-mono-num text-[11px] font-bold text-emerald-300">
                  v{latest.version}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">{latest.title}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-slate-900 text-slate-200 hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-2.5">
          {latest.highlights.map((item) => (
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
        </div>

        <div className="border-t border-white/10 p-4 bg-slate-900/40">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-sm font-extrabold text-slate-950 transition-colors"
          >
            Harika, Oyuna Geç!
          </button>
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
