import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

if ('serviceWorker' in navigator) {
  try {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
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
        const checkUpdate = () => {
          registration.update().catch(() => {});
        };
        window.setInterval(checkUpdate, 60 * 1000);
        window.addEventListener('focus', checkUpdate);
        window.addEventListener('online', checkUpdate);
      },
      onNeedRefresh() {
        void updateSW(true);
      },
      onRegisterError(err) {
        console.warn('[PWA] Service worker kayıt uyarısı:', err);
      },
    });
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
