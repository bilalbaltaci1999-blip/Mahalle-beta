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

// Do not unregister service workers or delete every browser cache on each launch.
// Clearing caches on every visit can cause repeated downloads and interfere with
// normal browser/PWA caching. Firebase initialization remains non-blocking.
window.setTimeout(() => {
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
