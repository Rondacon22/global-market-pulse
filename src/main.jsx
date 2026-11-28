import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Note: StrictMode is intentionally omitted — the live simulator and alert engine
// are long-lived singletons and double-invoked effects would duplicate the seeded alert feed.
createRoot(document.getElementById('root')).render(<App />);

// Keep Chrome/Android's install prompt so the Phone alerts card can offer "Install app".
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window.__gmpInstallPrompt = e; });

// Service worker: enables "Add to Home Screen" and phone notifications.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('SW registration failed', e));
  });
}
