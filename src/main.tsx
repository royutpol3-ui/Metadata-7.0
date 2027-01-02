import '@fontsource/fraunces/600.css';
import '@fontsource/fraunces/600-italic.css';
import '@fontsource/fraunces/700.css';
import '@fontsource/plus-jakarta-sans/400.css';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const SW_RELOAD_GUARD_KEY = 'roy-metadata-pro:sw-reloaded-at';
const SW_UPDATE_INTERVAL_MS = 60 * 1000;
const hadSwController =
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  Boolean(navigator.serviceWorker.controller);

let isRefreshingForSwUpdate = false;

function triggerSafeReload() {
  if (isRefreshingForSwUpdate || typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  try {
    const lastReload = Number(sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || '0');
    if (Date.now() - lastReload < 15_000) return;
    sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
  isRefreshingForSwUpdate = true;
  window.location.reload();
}

if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadSwController) return;
    triggerSafeReload();
  });
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerSafeReload();
  });
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    void updateSW(true);
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    if (registration.waiting) {
      void updateSW(true);
    }
    const checkForUpdate = () => {
      if (document.visibilityState === 'hidden') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void registration
        .update()
        .then(() => {
          if (registration.waiting) {
            void updateSW(true);
          }
        })
        .catch(() => {});
    };
    checkForUpdate();
    window.setInterval(checkForUpdate, SW_UPDATE_INTERVAL_MS);
    window.addEventListener('focus', checkForUpdate);
    window.addEventListener('online', checkForUpdate);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        checkForUpdate();
      }
    });
  },
});


createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
