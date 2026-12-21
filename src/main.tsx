import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {installGlobalErrorShield} from './game/errorReporter.ts';
import {consumeGoogleRedirectResult, testConnection} from './firebase.ts';
import './index.css';

installGlobalErrorShield();

window.setTimeout(() => {
  void testConnection().catch(() => {});
  void consumeGoogleRedirectResult().catch(() => {});
}, 0);

if (typeof window !== 'undefined' && window.location.search.includes('_u=')) {
  try {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('_u');
    window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  } catch {
    // Ignore history API issues
  }
}

interface MahalleWindow extends Window {
  __applyMahalleUpdate?: () => Promise<void>;
  __checkMahalleUpdate?: () => Promise<boolean>;
  __mahalleUpdatePending?: boolean;
}

if ('serviceWorker' in navigator) {
  try {
    const win = window as unknown as MahalleWindow;
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;
    let userInitiatedUpdate = false;

    const notifyPendingUpdate = () => {
      win.__mahalleUpdatePending = true;
      window.dispatchEvent(new CustomEvent('mahalle:update-available'));
    };

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      if (!userInitiatedUpdate) {
        // Route through React auto-update gate so player progress & position are saved BEFORE reload
        notifyPendingUpdate();
        return;
      }
      refreshing = true;
      try {
        localStorage.setItem('mahalle_krali_just_updated', '1');
      } catch {
        // Ignore storage error
      }
      window.location.reload();
    });

    const updateSW = registerSW({
      immediate: true,
      onRegisteredSW(_swUrl, registration) {
        if (!registration) return;

        if (registration.waiting) {
          notifyPendingUpdate();
        }

        const checkUpdate = async () => {
          try {
            await registration.update();
            if (registration.waiting) {
              notifyPendingUpdate();
              return true;
            }
            return Boolean(win.__mahalleUpdatePending);
          } catch {
            return false;
          }
        };

        win.__checkMahalleUpdate = checkUpdate;

        window.setInterval(() => {
          if (document.visibilityState === 'visible') {
            void checkUpdate();
          }
        }, 30 * 1000);
        window.addEventListener('focus', () => {
          void checkUpdate();
        });
        window.addEventListener('online', () => {
          void checkUpdate();
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            void checkUpdate();
          }
        });
      },
      onNeedRefresh() {
        win.__applyMahalleUpdate = async () => {
          userInitiatedUpdate = true;
          await updateSW(true);
        };
        notifyPendingUpdate();
      },
      onRegisterError(err) {
        console.warn('[PWA] Service worker kayıt uyarısı:', err);
      },
    });

    win.__applyMahalleUpdate = async () => {
      userInitiatedUpdate = true;
      await updateSW(true);
    };
  } catch {
    // Ignore unsupported service worker registration environments
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
