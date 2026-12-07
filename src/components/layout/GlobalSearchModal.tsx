import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Search, X } from 'lucide-react';
import { db } from '@/db/database';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/utils/cn';
import { searchAtlasRecords, type GlobalSearchItem } from '@/utils/globalSearch';

export function GlobalSearchModal() {
  const navigate = useNavigate();
  const { searchOpen, setSearchOpen } = useUIStore();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const trips = useLiveQuery(() => (searchOpen ? db.trips.toArray() : []), [searchOpen], []);
  const countries = useLiveQuery(
    () => (searchOpen ? db.countries.toArray() : []),
    [searchOpen],
    [],
  );
  const cities = useLiveQuery(() => (searchOpen ? db.cities.toArray() : []), [searchOpen], []);
  const places = useLiveQuery(() => (searchOpen ? db.places.toArray() : []), [searchOpen], []);
  const docs = useLiveQuery(() => (searchOpen ? db.travelDocs.toArray() : []), [searchOpen], []);
  const tasks = useLiveQuery(() => (searchOpen ? db.tasks.toArray() : []), [searchOpen], []);
  const memories = useLiveQuery(
    () => (searchOpen ? db.memories.toArray() : []),
    [searchOpen],
    [],
  );
  const wishes = useLiveQuery(() => (searchOpen ? db.wishes.toArray() : []), [searchOpen], []);

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!useUIStore.getState().searchOpen);
      } else if (e.key === 'Escape' && useUIStore.getState().searchOpen) {
        e.preventDefault();
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [setSearchOpen]);

  useEffect(() => {
    if (searchOpen) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  }, [searchOpen]);

  const groups = useMemo(
    () =>
      searchAtlasRecords(query, {
        trips,
        countries,
        cities,
        places,
        docs,
        tasks,
        memories,
        wishes,
      }),
    [query, trips, countries, cities, places, docs, tasks, memories, wishes],
  );

  const flatItems = useMemo<GlobalSearchItem[]>(
    () => groups.flatMap((g) => g.items),
    [groups],
  );

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!searchOpen) return null;

  const handleSelectItem = (item: GlobalSearchItem) => {
    setSearchOpen(false);
    navigate(item.to);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (flatItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[activeIndex] ?? flatItems[0];
      if (target) handleSelectItem(target);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Busca global"
      onClick={(e) => {
        if (e.target === e.currentTarget) setSearchOpen(false);
      }}
    >
      <div className="atlas-card w-full max-w-2xl overflow-hidden bg-[var(--bg-card-solid)] shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Buscar viagens, países, lugares, documentos, tarefas, memórias, desejos..."
            aria-label="Campo de busca global"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            aria-label="Fechar busca"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3">
          {!query.trim() ? (
            <div className="py-8 text-center text-xs text-[var(--text-muted)] space-y-2">
              <p>Digite para buscar em todo o seu Atlas Pessoal localmente (100% offline).</p>
              <p className="text-[11px]">
                Dica: use as setas ↑ / ↓ e <kbd className="rounded border px-1">Enter</kbd> para
                navegar rapidamente.
              </p>
            </div>
          ) : flatItems.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              Nenhum resultado encontrado para &quot;{query}&quot;.
            </p>
          ) : (
            <div className="space-y-3">
              {groups.map((group) => (
                <div key={group.key}>
                  <p className="px-2 pb-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((item) => {
                      const idx = flatItems.indexOf(item);
                      const isActive = idx === activeIndex;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => handleSelectItem(item)}
                            className={cn(
                              'flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-xs transition cursor-pointer',
                              isActive
                                ? 'bg-[var(--primary)]/12 text-[var(--text-primary)]'
                                : 'hover:bg-[var(--bg-subtle)] text-[var(--text-primary)]',
                            )}
                          >
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{item.title}</p>
                              <p className="text-[11px] text-[var(--text-muted)] truncate">
                                {item.subtitle}
                              </p>
                            </div>
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[var(--primary)]">
                              {item.badge}
                              <ArrowRight className="h-3 w-3" aria-hidden="true" />
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
