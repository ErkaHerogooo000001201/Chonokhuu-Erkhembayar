import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const msg = error instanceof Error ? error.message : String(error ?? '');
    return { hasError: true, errorMessage: msg };
  }

  render() {
    if (this.state.hasError) {
      const isQuota = this.state.errorMessage.toLowerCase().includes('quota exceeded');
      return (
        <div className="min-h-dvh flex items-center justify-center bg-surface text-on-surface p-6">
          <div className="max-w-sm w-full bg-surface-container-low border border-outline-variant rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-lg font-bold">
              {isQuota
                ? 'Өдрийн өгөгдлийн лимит дүүрлээ'
                : 'Хуудас ачаалахад саатал гарлаа'}
            </h1>
            <p className="text-sm text-on-surface-variant">
              {isQuota
                ? 'Firestore үнэгүй багцын өдрийн лимит дүүрсэн тул маргааш дахин шинэчлэгдэнэ.'
                : 'Түр тохиргоог цэвэрлээд дахин ачаалж үзнэ үү.'}
            </p>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem('ub_air_color_theme_v1');
                  localStorage.removeItem('ub_air_medical_conditions_v1');
                } catch {
                  // ignore
                }
                window.location.reload();
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-electric-cyan text-[#0f172a] text-sm font-bold cursor-pointer"
            >
              Дахин ачаалах
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <FirebaseProvider>
      <App />
    </FirebaseProvider>
  </AppErrorBoundary>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
