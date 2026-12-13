import { createRoot } from 'react-dom/client';
import Root from './Root';
import './index.css';
import { startErrorReporting } from './services/errorReport';

startErrorReporting();

// Scroll-reveal and count-up motion only when the visitor hasn't asked for reduced motion.
if (!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('motion');

// Note: StrictMode is intentionally omitted — the live simulator and alert engine
// are long-lived singletons and double-invoked effects would duplicate the seeded alert feed.
createRoot(document.getElementById('root')).render(<Root />);

// Keep Chrome/Android's install prompt so the Phone alerts card can offer "Install app".
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__gmpInstallPrompt = e; });

// Service worker: enables "Add to Home Screen" and phone notifications.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).catch((e) => console.warn('SW registration failed', e));
  });
}
