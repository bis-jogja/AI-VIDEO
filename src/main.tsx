import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    if ('caches' in window) {
      void caches.keys().then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('karsastudio')).map((k) => caches.delete(k)))
      );
    }
    void navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((reg) => reg.update().catch(() => undefined))
      .catch(() => undefined);
  });
}

const rootEl = document.getElementById('root')!;

window.addEventListener('error', (event) => {
  if (rootEl && rootEl.childElementCount === 0) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0B0F17;color:#F8FAFC;font-family:system-ui,sans-serif;';
    const card = document.createElement('div');
    card.style.cssText = 'max-width:480px;border:1px solid #334155;border-radius:12px;padding:24px;background:#0F172A;';
    const h2 = document.createElement('h2');
    h2.style.cssText = 'margin:0 0 8px;font-size:18px;';
    h2.textContent = 'Gagal memuat Celeng Konten';
    const p = document.createElement('p');
    p.style.cssText = 'margin:0 0 16px;font-size:13px;color:#94A3B8;';
    p.textContent = String(event.message || 'Terjadi kesalahan saat memulai aplikasi.');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Muat Ulang';
    btn.style.cssText = 'padding:8px 16px;border:0;border-radius:8px;background:#4F46E5;color:#fff;font-size:13px;cursor:pointer;';
    btn.onclick = () => window.location.reload();
    card.append(h2, p, btn);
    wrap.append(card);
    rootEl.append(wrap);
  }
});

createRoot(rootEl).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
