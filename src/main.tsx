import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import './index-part2.css';
import './index-part3.css';
// v13 analytics data-lab redesign + UI polish (after index.css, wins cascade).
import './polish.css';
// Capture beforeinstallprompt as early as possible (install button fix).
import './hooks/usePWAInstall';

// Register service worker for PWA offline caching & auto-updates.
// v18: force fresh deploys — check for a new SW on load + hourly, and
// reload once when a new SW takes control so old HTML never mixes
// with new hashed CSS/JS (the v17 stale/broken-layout incident).
let swReloaded = false;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded) return;
    swReloaded = true;
    window.location.reload();
  });
}
registerSW({
  immediate: true,
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    registration.update().catch(() => undefined);
    window.setInterval(() => {
      registration.update().catch(() => undefined);
    }, 60 * 60 * 1000);
  },
});

createRoot(document.getElementById('root')!).render(<App />);

// v15 speed: pause decorative animations while the tab/app is hidden.
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('doc-hidden', document.hidden);
});
