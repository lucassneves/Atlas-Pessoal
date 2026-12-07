import { useEffect, useMemo, useState } from 'react';
import { Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { MEMORY_CATEGORIES, saveMemory } from '@/db/diaryActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Memory, Place, Trip } from '@/types/models';
import { cn } from '@/utils/cn';

interface MemoryModalProps {
  open: boolean;
  memory?: Memory | null;
  defaultTripId?: string;
  trips: Trip[];
  places: Place[];
  onClose: () => void;
  onSaved?: (memory: Memory) => void;
}

export function MemoryModal({
  open,
  memory,
  defaultTripId,
  trips,
  places,
  onClose,
  onSaved,
}: MemoryModalProps) {
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState('');
  const [texto, setTexto] = useState('');
  const [tripId, setTripId] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [categoria, setCategoria] = useState<string>('Momento');
  const [tagsText, setTagsText] = useState('');
  const [favorita, setFavorita] = useState(false);
  const [linkFotos, setLinkFotos] = useState('');
  const [saving, setSaving] = useState(false);

  const selectablePlaces = useMemo(() => {
    const visible = places.filter((p) => !p.isCasa);
    const filtered = tripId ? visible.filter((p) => !p.tripId || p.tripId === tripId) : visible;
    return [...filtered].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [places, tripId]);

  useEffect(() => {
    if (!open) return;

    if (memory) {
      setTitulo(memory.titulo);
      setData(memory.data);
      setTexto(memory.texto);
      setTripId(memory.tripId ?? '');
      setPlaceId(memory.placeId ?? '');
      setCategoria(memory.categoria ?? 'Momento');
      setTagsText(memory.tags.join(', '));
      setFavorita(memory.favorita);
      setLinkFotos(memory.linkFotos ?? '');
      return;
    }

    setTitulo('');
    setData(new Date().toISOString().slice(0, 10));
    setTexto('');
    setTripId(defaultTripId ?? '');
    setPlaceId('');
    setCategoria('Momento');
    setTagsText('');
    setFavorita(false);
    setLinkFotos('');
  }, [open, memory, defaultTripId]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);

      const saved = await saveMemory({
        id: memory?.id,
        tripId: tripId || undefined,
        placeId: placeId || undefined,
        titulo,
        data,
        texto,
        categoria: categoria || undefined,
        tags,
        favorita,
        linkFotos: linkFotos || undefined,
      });

      toast.success(`Memória "${saved.titulo}" salva.`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      let friendly = err instanceof Error ? err.message : 'Erro ao salvar memória.';
      try {
        const parsed = JSON.parse(friendly) as Array<{ message?: string }>;
        if (Array.isArray(parsed) && parsed[0]?.message) {
          friendly = parsed[0].message;
        }
      } catch {
        // Mensagem já legível
      }
      toast.error(friendly);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-memory-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-memory-title" className="font-serif text-xl font-semibold">
            {memory ? 'Editar memória' : 'Nova memória'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block sm:col-span-2">
              <SectionLabel className="mb-1">Título *</SectionLabel>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ex.: Pôr do sol no Teleférico de Quito"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Data *</SectionLabel>
              <input
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Relato *</SectionLabel>
            <textarea
              rows={4}
              required
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="O que aconteceu, cheiros, comidas, pessoas, impressões..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Viagem</SectionLabel>
              <select
                value={tripId}
                onChange={(e) => {
                  setTripId(e.target.value);
                  setPlaceId('');
                }}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Sem viagem vinculada</option>
                {trips.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Lugar (opcional)</SectionLabel>
              <select
                value={placeId}
                onChange={(e) => setPlaceId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Nenhum lugar específico</option>
                {selectablePlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Categoria</SectionLabel>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Tags (separadas por vírgula)</SectionLabel>
              <input
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Ex.: mirante, andes, café"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">
              Link das fotos (opcional — álbum Google Fotos, Drive etc.)
            </SectionLabel>
            <input
              type="url"
              value={linkFotos}
              onChange={(e) => setLinkFotos(e.target.value)}
              placeholder="https://photos.app.goo.gl/..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              O app não envia nem guarda arquivos de fotos para permanecer leve e offline.
            </p>
          </label>

          <button
            type="button"
            onClick={() => setFavorita((v) => !v)}
            aria-pressed={favorita}
            className={cn(
              'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer',
              favorita
                ? 'border-[var(--accent-gold)] bg-[var(--accent-gold)]/15 text-[var(--text-primary)]'
                : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
            )}
          >
            <Star
              className={cn('h-3.5 w-3.5', favorita && 'fill-[var(--accent-gold)] text-[var(--accent-gold)]')}
              aria-hidden="true"
            />
            {favorita ? 'Memória favorita' : 'Marcar como memória favorita'}
          </button>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar memória
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
