import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import {installGlobalErrorShield} from './game/errorReporter.ts';
import {consumeGoogleRedirectResult, testConnection} from './firebase.ts';
import './index.css';

installGlobalErrorShield();

if (typeof window !== 'undefined' && window.location.search.includes('_u=')) {
  try {
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('_u');
    window.history.replaceState({}, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
  } catch {
    // Ignore history API issues
  }
}

// Non-blocking cleanup: unregister any leftover service worker and wipe stale caches on every host
// so no browser is ever stuck on a broken cached SW or Workbox offline error.
window.setTimeout(() => {
  try {
    if ('serviceWorker' in navigator && typeof navigator.serviceWorker.getRegistrations === 'function') {
      void navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister().catch(() => false))))
        .catch(() => {});
    }
    if (typeof caches !== 'undefined' && typeof caches.keys === 'function') {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k).catch(() => false))))
        .catch(() => {});
    }
  } catch {
    // Ignore unsupported storage/serviceWorker APIs
  }
  void testConnection().catch(() => {});
  void consumeGoogleRedirectResult().catch(() => {});
}, 0);

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
