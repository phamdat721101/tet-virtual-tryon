import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';

interface BoundaryState {
  errorMessage: string | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  state: BoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { errorMessage: error.message || 'Lỗi hiển thị không mong muốn.' };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('TetFitBoundary:', error, info);
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg-base p-6 text-text-primary">
          <div className="max-w-md space-y-3 rounded-2xl border border-tet-gold/40 bg-bg-panel p-6 text-center shadow-xl">
            <h2 className="font-display text-lg font-bold text-tet-gold">
              Đã xảy ra lỗi hiển thị
            </h2>
            <p className="text-xs text-text-muted">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="cursor-pointer rounded-xl bg-tet-red px-4 py-2 text-xs font-semibold text-white hover:bg-tet-red-bright"
            >
              Tải lại Tết Fit Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </StrictMode>,
);
