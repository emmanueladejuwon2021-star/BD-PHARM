import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './styles/index.css';
import './styles/seasonal.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Keep the loading screen from index.html on top until the first data is ready.
const bootDelay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function removeBootScreen() {
  const el = document.getElementById('app-loading-screen');
  if (!el) return;
  el.classList.add('bd-loading-hide');
  document.documentElement.classList.remove('bd-loading');
  window.setTimeout(() => el.remove(), 450);
}

function finishBoot() {
  let token = null;
  try {
    token = localStorage.getItem('pharmalink_token');
  } catch (_) {}

  const pageLoaded =
    document.readyState === 'complete'
      ? Promise.resolve()
      : new Promise((resolve) => window.addEventListener('load', () => resolve(), { once: true }));

  const waits = [
    Promise.race([pageLoaded, bootDelay(4000)]),
    Promise.race([fetch('/api/health').catch(() => {}), bootDelay(6000)])
  ];
  if (token) {
    waits.push(
      Promise.race([
        fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }).catch(() => {}),
        bootDelay(6000)
      ])
    );
  }

  Promise.all(waits).then(() => {
    requestAnimationFrame(() => requestAnimationFrame(removeBootScreen));
  });
}

finishBoot();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration failed (e.g., non-HTTPS preview)
    });
  });
}
