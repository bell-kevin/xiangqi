import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Installs the service worker that caches the app for offline play. Only in a
// production build: in development it would serve stale modules.
//
// When a new release is published, the new service worker takes over as soon
// as it has downloaded (it skips waiting), and the page reloads once onto it,
// so you never keep playing on a stale copy. The game itself is saved in
// localStorage, so the reload carries on where you were.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Not on the very first install: that page is already the current version.
    if (!hadController || reloaded) return;
    reloaded = true;
    window.location.reload();
  });
  window.addEventListener('load', () => {
    navigator.serviceWorker
      // `updateViaCache: 'none'` checks sw.js with the server every time instead
      // of the browser's HTTP cache, so updates are noticed straight away.
      .register('./sw.js', { updateViaCache: 'none' })
      .then((registration) => registration.update())
      .catch((error) => {
        console.error('Offline support is unavailable:', error);
      });
  });
  // Coming back to a tab that was left open also checks for a new release.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      navigator.serviceWorker.getRegistration().then((registration) => registration?.update());
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
