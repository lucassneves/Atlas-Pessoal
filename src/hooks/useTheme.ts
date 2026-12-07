import { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import type { ThemePreference } from '@/types/models';

const THEME_ORDER: ThemePreference[] = ['auto', 'claro', 'escuro'];

const THEME_LABELS: Record<ThemePreference, string> = {
  auto: 'Tema Automático',
  claro: 'Tema Claro',
  escuro: 'Tema Escuro',
};

function resolveAppliedTheme(preference: ThemePreference): 'light' | 'dark' {
  if (preference === 'claro') return 'light';
  if (preference === 'escuro') return 'dark';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function useTheme() {
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const preference: ThemePreference = settings?.tema ?? 'auto';
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>(() =>
    resolveAppliedTheme(preference),
  );

  useEffect(() => {
    try {
      localStorage.setItem('atlas-theme', preference);
    } catch {
      // Ignora erro de quota/privacidade no storage
    }

    const apply = () => {
      const next = resolveAppliedTheme(preference);
      setResolvedTheme(next);
      document.documentElement.setAttribute('data-theme', next);
    };

    apply();

    if (preference !== 'auto' || typeof window === 'undefined' || !window.matchMedia) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => apply();
    mediaQuery.addEventListener('change', onChange);
    return () => mediaQuery.removeEventListener('change', onChange);
  }, [preference]);

  const setTheme = useCallback(async (next: ThemePreference) => {
    const current = await db.settings.get('singleton');
    if (!current) return;
    await db.settings.update('singleton', {
      tema: next,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const cycleTheme = useCallback(async () => {
    const idx = THEME_ORDER.indexOf(preference);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length] ?? 'auto';
    await setTheme(next);
    return next;
  }, [preference, setTheme]);

  return {
    preference,
    resolvedTheme,
    label: THEME_LABELS[preference],
    setTheme,
    cycleTheme,
  };
}
