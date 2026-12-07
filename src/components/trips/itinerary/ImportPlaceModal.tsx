import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Place } from '@/types/models';
import type { TripDayOption } from '@/utils/tripDays';

interface ImportPlaceModalProps {
  open: boolean;
  onClose: () => void;
  tripImportablePlaces: Place[];
  dayBuckets: TripDayOption[];
  onImport: (placeId: string, dateChoice: string) => Promise<void>;
}

export function ImportPlaceModal({
  open,
  onClose,
  tripImportablePlaces,
  dayBuckets,
  onImport,
}: ImportPlaceModalProps) {
  const [selectedPlaceId, setSelectedPlaceId] = useState('');
  const [selectedDateChoice, setSelectedDateChoice] = useState('');

  const effectivePlaceId =
    tripImportablePlaces.some((p) => p.id === selectedPlaceId)
      ? selectedPlaceId
      : (tripImportablePlaces[0]?.id ?? '');

  const effectiveDateChoice =
    selectedDateChoice || dayBuckets[0]?.dateISO || 'sem_data';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectivePlaceId) return;
    await onImport(effectivePlaceId, effectiveDateChoice);
    setSelectedPlaceId('');
    setSelectedDateChoice('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Adicionar dos lugares marcados" size="md">
      {tripImportablePlaces.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          Todos os pins vinculados a esta viagem já estão no roteiro (ou nenhum pin foi vinculado
          ainda no Explorar mapa).
        </p>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block">
            <SectionLabel className="mb-1">Lugar marcado nesta viagem</SectionLabel>
            <select
              value={effectivePlaceId}
              onChange={(e) => setSelectedPlaceId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            >
              {tripImportablePlaces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Dia do roteiro</SectionLabel>
            <select
              value={effectiveDateChoice}
              onChange={(e) => setSelectedDateChoice(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            >
              {dayBuckets.map((d) => (
                <option key={d.dateISO} value={d.dateISO}>
                  {d.shortLabel}
                </option>
              ))}
              <option value="sem_data">Ideias sem data</option>
            </select>
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" type="button" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit">Incluir no roteiro</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
