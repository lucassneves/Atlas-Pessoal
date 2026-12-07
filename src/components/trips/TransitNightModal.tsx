import { useEffect, useMemo, useState } from 'react';
import { DateTime } from 'luxon';
import { toast } from 'sonner';
import {
  TRANSPORT_TYPE_LABELS,
  removeTransitNight,
  saveTransitNights,
} from '@/db/bookingActions';
import { TransportTypeIcon } from '@/components/trips/TransportTypeIcon';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { TransitNight, TransportType } from '@/types/models';
import { cn } from '@/utils/cn';

interface TransitNightModalProps {
  open: boolean;
  tripId: string;
  tripInicio?: string;
  tripFim?: string;
  initialDate?: string;
  editingEntry?: TransitNight | null;
  onClose: () => void;
}

const TRANSPORT_OPTIONS: TransportType[] = ['onibus', 'voo', 'carro', 'trem', 'barco', 'outro'];

function formatShortDayMonth(isoDate: string): string {
  const dt = DateTime.fromISO(isoDate).setLocale('pt-BR');
  if (!dt.isValid) return isoDate;
  const month = dt.toFormat('LLL').replace('.', '').toLowerCase();
  return `${dt.day} ${month}`;
}

export function TransitNightModal({
  open,
  tripId,
  tripInicio,
  tripFim,
  initialDate,
  editingEntry,
  onClose,
}: TransitNightModalProps) {
  const isEditing = Boolean(editingEntry);

  const [meio, setMeio] = useState<TransportType>('onibus');
  const [data, setData] = useState('');
  const [noitesStr, setNoitesStr] = useState('1');
  const [nota, setNota] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (editingEntry) {
      setMeio(editingEntry.meio);
      setData(editingEntry.data);
      setNoitesStr('1');
      setNota(editingEntry.nota ?? '');
      return;
    }

    const fallbackDate = initialDate || tripInicio || new Date().toISOString().slice(0, 10);
    setMeio('onibus');
    setData(fallbackDate);
    setNoitesStr('1');
    setNota('');
  }, [open, editingEntry, initialDate, tripInicio]);

  const previewText = useMemo(() => {
    if (!data) return '';
    const start = DateTime.fromISO(data).startOf('day');
    if (!start.isValid) return '';
    const count = isEditing ? 1 : Math.min(30, Math.max(1, Number(noitesStr) || 1));
    if (count === 1) {
      const next = start.plus({ days: 1 }).toISODate();
      return `Cobre a noite de ${formatShortDayMonth(data)} para ${next ? formatShortDayMonth(next) : ''}.`;
    }
    const end = start.plus({ days: count }).toISODate();
    return `Cobre ${count} noites (${formatShortDayMonth(data)} → ${end ? formatShortDayMonth(end) : ''}).`;
  }, [data, noitesStr, isEditing]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) {
      toast.error('Informe a data da noite em trânsito.');
      return;
    }

    const parsedNights = isEditing ? 1 : Math.min(30, Math.max(1, Math.round(Number(noitesStr) || 1)));

    setSaving(true);
    try {
      if (editingEntry && editingEntry.data !== data) {
        await removeTransitNight(tripId, editingEntry.data);
      }
      await saveTransitNights({
        tripId,
        data,
        noites: parsedNights,
        meio,
        nota: nota.trim() || undefined,
      });

      toast.success(
        isEditing
          ? 'Noite em trânsito atualizada.'
          : parsedNights === 1
            ? 'Noite em trânsito registrada.'
            : `${parsedNights} noites em trânsito registradas.`,
      );
      onClose();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Não foi possível salvar a noite em trânsito.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      subtitle={<SectionLabel>Cobertura de noites</SectionLabel>}
      title={isEditing ? 'Editar noite em trânsito' : 'Registrar noite em trânsito'}
      size="lg"
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <div>
          <SectionLabel className="mb-1.5">Meio de transporte *</SectionLabel>
          <div className="grid grid-cols-3 gap-2">
            {TRANSPORT_OPTIONS.map((opt) => {
              const active = meio === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setMeio(opt)}
                  aria-pressed={active}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors cursor-pointer',
                    active
                      ? 'border-[var(--primary)] bg-[var(--primary)]/12 text-[var(--primary)]'
                      : 'border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]',
                  )}
                >
                  <TransportTypeIcon
                    tipo={opt}
                    className={cn(
                      'h-4 w-4 shrink-0',
                      active ? 'text-[var(--primary)]' : 'text-[var(--text-muted)]',
                    )}
                  />
                  <span>{TRANSPORT_TYPE_LABELS[opt]}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className={cn('grid grid-cols-1 gap-3', !isEditing && 'sm:grid-cols-2')}>
          <label className="block">
            <SectionLabel className="mb-1">Noite de *</SectionLabel>
            <input
              type="date"
              required
              min={tripInicio || undefined}
              max={tripFim || undefined}
              value={data}
              onChange={(e) => setData(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          {!isEditing && (
            <label className="block">
              <SectionLabel className="mb-1">Quantas noites</SectionLabel>
              <input
                type="number"
                min={1}
                max={30}
                value={noitesStr}
                onChange={(e) => setNoitesStr(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          )}
        </div>

        {previewText && (
          <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
            {previewText}
          </p>
        )}

        <label className="block">
          <SectionLabel className="mb-1">Observação (opcional)</SectionLabel>
          <input
            type="text"
            maxLength={200}
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ex.: Ônibus noturno, estrada de carro, voo da madrugada…"
            className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
          />
        </label>

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? 'Salvando…' : isEditing ? 'Salvar alterações' : 'Salvar noite em trânsito'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
