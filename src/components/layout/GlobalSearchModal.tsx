import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Search, X } from 'lucide-react';
import { db } from '@/db/database';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/utils/cn';
import { searchAtlasRecords, type GlobalSearchItem } from '@/utils/globalSearch';

const EMPTY_LIST: never[] = [];

function GlobalSearchDialogContent({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const trips = useLiveQuery(() => db.trips.toArray(), [], EMPTY_LIST);
  const countries = useLiveQuery(() => db.countries.toArray(), [], EMPTY_LIST);
  const cities = useLiveQuery(() => db.cities.toArray(), [], EMPTY_LIST);
  const places = useLiveQuery(() => db.places.toArray(), [], EMPTY_LIST);
  const docs = useLiveQuery(() => db.travelDocs.toArray(), [], EMPTY_LIST);
  const tasks = useLiveQuery(() => db.tasks.toArray(), [], EMPTY_LIST);
  const memories = useLiveQuery(() => db.memories.toArray(), [], EMPTY_LIST);
  const wishes = useLiveQuery(() => db.wishes.toArray(), [], EMPTY_LIST);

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

  const handleSelectItem = (item: GlobalSearchItem) => {
    onClose();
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

  const activeItem = flatItems[activeIndex];

  return (
    <Dialog.Root
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs" />
        <Dialog.Content
          aria-label="Busca global"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            inputRef.current?.focus();
          }}
          className="atlas-card fixed top-16 left-1/2 z-50 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 overflow-hidden bg-[var(--bg-card-solid)] shadow-2xl focus:outline-none"
        >
          <Dialog.Title className="sr-only">Busca global no Atlas Pessoal</Dialog.Title>
          <Dialog.Description className="sr-only">
            Pesquise localmente em viagens, países, lugares, documentos, tarefas, memórias e desejos.
          </Dialog.Description>

          <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
            <Search className="h-4 w-4 shrink-0 text-[var(--primary)]" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              role="combobox"
              aria-expanded={flatItems.length > 0}
              aria-controls="global-search-listbox"
              aria-activedescendant={activeItem ? `gs-opt-${activeItem.id}` : undefined}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
              placeholder="Buscar viagens, países, lugares, documentos, tarefas, memórias, desejos..."
              aria-label="Campo de busca global"
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Fechar busca"
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-3" id="global-search-listbox" role="listbox">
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
                          <li key={item.id} id={`gs-opt-${item.id}`} role="option" aria-selected={isActive}>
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
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function GlobalSearchModal() {
  const { searchOpen, setSearchOpen } = useUIStore();

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(!useUIStore.getState().searchOpen);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [setSearchOpen]);

  if (!searchOpen) return null;

  return <GlobalSearchDialogContent onClose={() => setSearchOpen(false)} />;
}
