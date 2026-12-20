import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { FirebaseProvider } from './contexts/FirebaseContext.tsx';
import { AdminPage } from './components/AdminPage.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AdminErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh flex items-center justify-center bg-surface text-on-surface p-6">
          <div className="max-w-sm w-full bg-surface-container-low border border-outline-variant rounded-2xl p-6 text-center space-y-4">
            <h1 className="text-lg font-bold">Админ хуудас ачаалахад алдаа гарлаа</h1>
            <p className="text-sm text-on-surface-variant">
              Хуудсаа дахин ачаалж үзнэ үү.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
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

const rootEl = document.getElementById('admin-root');
if (rootEl) {
  createRoot(rootEl).render(
    <AdminErrorBoundary>
      <FirebaseProvider>
        <AdminPage
          onExitAdmin={() => {
            window.location.href = '/';
          }}
        />
      </FirebaseProvider>
    </AdminErrorBoundary>
  );
}
