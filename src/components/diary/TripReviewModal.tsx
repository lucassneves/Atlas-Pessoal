import { useEffect, useState } from 'react';
import { Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { saveTripReview } from '@/db/diaryActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Place, Trip } from '@/types/models';
import { cn } from '@/utils/cn';

interface TripReviewModalProps {
  open: boolean;
  trip: Trip;
  places: Place[];
  onClose: () => void;
}

export function TripReviewModal({ open, trip, places, onClose }: TripReviewModalProps) {
  const [stars, setStars] = useState<number | undefined>(undefined);
  const [text, setText] = useState('');
  const [preferredIds, setPreferredIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const selectablePlaces = places.filter((p) => !p.isCasa);

  useEffect(() => {
    if (!open) return;
    setStars(trip.avaliacaoEstrelas);
    setText(trip.avaliacaoTexto ?? '');
    setPreferredIds(trip.lugaresPreferidosIds ?? []);
  }, [open, trip]);

  if (!open) return null;

  const togglePreferred = (id: string) => {
    setPreferredIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    await saveTripReview(trip.id, {
      avaliacaoEstrelas: stars,
      avaliacaoTexto: text,
      lugaresPreferidosIds: preferredIds,
    });
    setSaving(false);
    toast.success('Avaliação pós-viagem salva.');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-trip-review-title"
    >
      <div className="atlas-card max-h-[90vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="modal-trip-review-title" className="font-serif text-xl font-semibold">
            Avaliação da viagem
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
          <div>
            <SectionLabel className="mb-1.5">Nota geral</SectionLabel>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((value) => {
                const active = (stars ?? 0) >= value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStars(value)}
                    aria-label={`${value} ${value === 1 ? 'estrela' : 'estrelas'}`}
                    aria-pressed={stars === value}
                    className="rounded-lg p-1.5 hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Star
                      className={cn(
                        'h-6 w-6 transition',
                        active
                          ? 'fill-[var(--accent-gold)] text-[var(--accent-gold)]'
                          : 'text-[var(--text-muted)]',
                      )}
                    />
                  </button>
                );
              })}
              {stars !== undefined && (
                <button
                  type="button"
                  onClick={() => setStars(undefined)}
                  className="ml-2 text-xs text-[var(--text-muted)] hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Avaliação pessoal</SectionLabel>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="O que foi inesquecível, o que faria diferente, conselhos para uma volta..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          {selectablePlaces.length > 0 && (
            <div>
              <SectionLabel className="mb-1.5">Lugares preferidos desta viagem</SectionLabel>
              <div className="flex flex-wrap gap-1.5">
                {selectablePlaces.map((place) => {
                  const selected = preferredIds.includes(place.id);
                  return (
                    <button
                      key={place.id}
                      type="button"
                      onClick={() => togglePreferred(place.id)}
                      aria-pressed={selected}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs transition cursor-pointer',
                        selected
                          ? 'bg-[var(--primary)] text-white'
                          : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                      )}
                    >
                      {place.nome}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar avaliação
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
