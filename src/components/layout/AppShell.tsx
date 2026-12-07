import { Suspense, useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { Menu, Search, WifiOff } from 'lucide-react';
import { Toaster } from 'sonner';
import { GlobalSearchModal } from '@/components/layout/GlobalSearchModal';
import { RouteErrorBoundary } from '@/components/layout/RouteErrorBoundary';
import { Sidebar } from '@/components/layout/Sidebar';
import { useTheme } from '@/hooks/useTheme';
import { useUIStore } from '@/stores/uiStore';

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-[var(--text-muted)]"
    >
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent" />
      <span>Carregando página…</span>
    </div>
  );
}

export function AppShell() {
  const { resolvedTheme } = useTheme();
  const { setMobileSidebarOpen, setSearchOpen, isOffline, setIsOffline } = useUIStore();

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setIsOffline]);

  return (
    <div className="flex min-h-screen">
      <a
        href="#conteudo-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[var(--primary)] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>

      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Barra superior mobile */}
        <header className="no-print sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-card)] bg-[var(--bg-card)] px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Abrir menu"
            className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <span className="font-serif text-lg text-[var(--text-primary)]">
            <strong className="font-semibold">Atlas</strong> <em className="italic">Pessoal</em>
          </span>

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Busca global"
              className="rounded-lg p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Search className="h-4.5 w-4.5" aria-hidden="true" />
            </button>
            {isOffline && (
              <span title="Modo offline" aria-label="Modo offline">
                <WifiOff className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </span>
            )}
          </div>
        </header>

        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            className="no-print flex items-center justify-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-xs font-medium text-[var(--text-primary)]"
          >
            <WifiOff className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
            <span>Você está sem internet — seus dados locais seguem disponíveis.</span>
          </div>
        )}

        <main
          id="conteudo-principal"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8 focus:outline-none"
        >
          <RouteErrorBoundary>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Outlet />
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>

      <Toaster
        position="bottom-center"
        theme={resolvedTheme}
        toastOptions={{
          style: {
            background: 'var(--primary)',
            color: '#ffffff',
            border: '1px solid rgba(255,255,255,0.16)',
            borderRadius: '14px',
          },
        }}
      />

      <GlobalSearchModal />
    </div>
  );
}
