import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';

// Note: StrictMode is intentionally omitted — the live simulator and alert engine
// are long-lived singletons and double-invoked effects would duplicate the seeded alert feed.
createRoot(document.getElementById('root')).render(<App />);
