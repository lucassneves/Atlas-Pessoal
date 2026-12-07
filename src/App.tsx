import { useEffect, useState } from 'react';
import { ensureSeeded } from '@/db/seed';
import { AppRouter } from '@/routes/AppRouter';

export function App() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    ensureSeeded()
      .then(() => {
        if (active) setReady(true);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Erro ao iniciar o banco local.');
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6 text-center">
        <div className="atlas-card max-w-md p-6">
          <h1 className="font-serif text-xl font-semibold">Não foi possível iniciar o Atlas</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)]">{error}</p>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="text-center">
          <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[var(--primary)] border-t-transparent" />
          <p className="font-serif text-lg text-[var(--text-primary)]">Abrindo seu Atlas Pessoal…</p>
        </div>
      </div>
    );
  }

  return <AppRouter />;
}

export default App;
