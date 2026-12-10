import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

registerSW({
  immediate: true,
  onNeedReload() {
    // Prevent unexpected mid-session reloads from service worker controller updates
  },
  onNeedRefresh() {
    // Allow users to continue browsing uninterrupted; updates apply on next fresh open
  },
  onRegisterError() {
    // Ignore registration errors silently in restricted environments
  },
});

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
