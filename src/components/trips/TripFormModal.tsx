import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { createTrip, updateTrip } from '@/db/tripActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { Trip, TripStatus } from '@/types/models';
import { cn } from '@/utils/cn';
import { TRIP_STATUS_META } from '@/utils/format';

interface TripFormModalProps {
  open: boolean;
  trip?: Trip | null;
  onClose: () => void;
  onSaved?: (trip: Trip) => void;
}

const formSchema = z
  .object({
    nome: z.string().trim().min(1, 'Informe o nome da viagem.'),
    status: z.enum(['ideia', 'planejamento', 'reservada', 'andamento', 'concluida', 'cancelada']),
    dateMode: z.enum(['definidas', 'aberto']),
    inicio: z.string().optional(),
    fim: z.string().optional(),
    dataEmAberto: z.string().optional(),
    caminhada: z.enum(['leve', 'moderada', 'intensa']),
    orcamentoValorStr: z.string().optional(),
    orcamentoMoeda: z.string(),
    moedaLocal: z.string().optional(),
    objetivos: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.dateMode === 'definidas' && data.inicio && data.fim) {
        return data.fim >= data.inicio;
      }
      return true;
    },
    {
      message: 'A data de término não pode ser anterior ao início.',
      path: ['fim'],
    },
  );

type FormValues = z.infer<typeof formSchema>;

const SUGGESTED_INTERESTS = [
  'Cultura',
  'Arquitetura',
  'Natureza',
  'Aventura',
  'Museus',
  'Gastronomia',
  'História',
  'Trilhas',
  'Praias',
  'Família',
];

const CURRENCY_OPTIONS = ['BRL', 'USD', 'EUR', 'GBP', 'MXN', 'ARS', 'CLP', 'PEN', 'COP'];
const STATUS_ORDER: TripStatus[] = [
  'ideia',
  'planejamento',
  'reservada',
  'andamento',
  'concluida',
  'cancelada',
];

export function TripFormModal({ open, trip, onClose, onSaved }: TripFormModalProps) {
  const isEditing = Boolean(trip);

  const [interesses, setInteresses] = useState<string[]>([]);
  const [customInterest, setCustomInterest] = useState('');
  const [participantes, setParticipantes] = useState<string[]>(['Viajante']);
  const [newParticipant, setNewParticipant] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      nome: '',
      status: 'planejamento',
      dateMode: 'definidas',
      inicio: '',
      fim: '',
      dataEmAberto: '',
      caminhada: 'moderada',
      orcamentoValorStr: '',
      orcamentoMoeda: 'BRL',
      moedaLocal: '',
      objetivos: '',
    },
  });

  const dateMode = watch('dateMode');

  useEffect(() => {
    if (!open) return;
    if (trip) {
      const hasOpenDate = !trip.inicio && !trip.fim && Boolean(trip.dataEmAberto);
      reset({
        nome: trip.nome,
        status: trip.status,
        dateMode: hasOpenDate ? 'aberto' : 'definidas',
        inicio: trip.inicio ?? '',
        fim: trip.fim ?? '',
        dataEmAberto: trip.dataEmAberto ?? '',
        caminhada: trip.caminhada,
        orcamentoValorStr: trip.orcamento ? String(trip.orcamento.valor) : '',
        orcamentoMoeda: trip.orcamento?.moeda ?? 'BRL',
        moedaLocal: trip.moedaLocal ?? '',
        objetivos: trip.objetivos ?? '',
      });
      setInteresses(trip.interesses);
      setParticipantes(trip.participantes.length > 0 ? trip.participantes : ['Viajante']);
    } else {
      reset({
        nome: '',
        status: 'planejamento',
        dateMode: 'definidas',
        inicio: '',
        fim: '',
        dataEmAberto: '',
        caminhada: 'moderada',
        orcamentoValorStr: '',
        orcamentoMoeda: 'BRL',
        moedaLocal: '',
        objetivos: '',
      });
      setInteresses([]);
      setParticipantes(['Viajante']);
    }
    setCustomInterest('');
    setNewParticipant('');
  }, [open, trip, reset]);

  if (!open) return null;

  const toggleInterest = (item: string) => {
    setInteresses((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const addInterest = () => {
    const clean = customInterest.trim();
    if (!clean) return;
    if (!interesses.includes(clean)) setInteresses((prev) => [...prev, clean]);
    setCustomInterest('');
  };

  const addParticipant = () => {
    const clean = newParticipant.trim();
    if (!clean) return;
    if (!participantes.includes(clean)) setParticipantes((prev) => [...prev, clean]);
    setNewParticipant('');
  };

  const onSubmit = async (values: FormValues) => {
    const rawBudget = values.orcamentoValorStr?.trim();
    let orcamentoValor: number | undefined;
    if (rawBudget) {
      const parsed = Number(rawBudget.replace(',', '.'));
      if (Number.isNaN(parsed) || parsed < 0) {
        toast.error('Valor de orçamento inválido.');
        return;
      }
      orcamentoValor = parsed;
    }

    const payload = {
      nome: values.nome,
      status: values.status,
      inicio: values.dateMode === 'definidas' ? values.inicio || undefined : undefined,
      fim: values.dateMode === 'definidas' ? values.fim || undefined : undefined,
      dataEmAberto: values.dateMode === 'aberto' ? values.dataEmAberto || undefined : undefined,
      interesses,
      caminhada: values.caminhada,
      participantes,
      orcamentoValor,
      orcamentoMoeda: values.orcamentoMoeda,
      moedaLocal: values.moedaLocal || undefined,
      objetivos: values.objetivos || undefined,
    };

    if (isEditing && trip) {
      const updated = await updateTrip(trip.id, payload);
      if (updated) {
        toast.success(`Viagem "${updated.nome}" atualizada.`);
        onSaved?.(updated);
      }
      onClose();
      return;
    }

    const created = await createTrip(payload);
    toast.success(`Viagem "${created.nome}" criada.`);
    onSaved?.(created);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-trip-form-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="modal-trip-form-title"
            className="font-serif text-xl font-semibold text-[var(--text-primary)]"
          >
            {isEditing ? 'Editar viagem' : 'Nova viagem'}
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

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label className="block">
              <SectionLabel className="mb-1">Nome da viagem *</SectionLabel>
              <input
                type="text"
                autoFocus
                placeholder="Ex.: Equador e Colômbia"
                {...register('nome')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
            </label>
            {errors.nome && <p className="mt-1 text-xs text-red-600">{errors.nome.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Status</SectionLabel>
              <select
                {...register('status')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {TRIP_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Nível de caminhada</SectionLabel>
              <select
                {...register('caminhada')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="leve">Leve</option>
                <option value="moderada">Moderada</option>
                <option value="intensa">Intensa</option>
              </select>
            </label>
          </div>

          {/* Datas definidas ou em aberto */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SectionLabel>Período</SectionLabel>
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    value="definidas"
                    {...register('dateMode')}
                    className="accent-[var(--primary)]"
                  />
                  Datas definidas
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    value="aberto"
                    {...register('dateMode')}
                    className="accent-[var(--primary)]"
                  />
                  Data em aberto
                </label>
              </div>
            </div>

            {dateMode === 'definidas' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <SectionLabel className="mb-1">Início</SectionLabel>
                  <input
                    type="date"
                    {...register('inicio')}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Término</SectionLabel>
                  <input
                    type="date"
                    {...register('fim')}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                  />
                </label>
                {errors.fim && (
                  <p className="sm:col-span-2 text-xs text-red-600">{errors.fim.message}</p>
                )}
              </div>
            ) : (
              <label className="block">
                <SectionLabel className="mb-1">Previsão aproximada</SectionLabel>
                <input
                  type="text"
                  placeholder="Ex.: Outubro–Novembro (data em aberto)"
                  {...register('dataEmAberto')}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                />
              </label>
            )}
          </div>

          {/* Orçamento e moeda local */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <SectionLabel className="mb-1">Orçamento previsto</SectionLabel>
              <input
                type="text"
                placeholder="Ex.: 1500"
                {...register('orcamentoValorStr')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Moeda do orçamento</SectionLabel>
              <select
                {...register('orcamentoMoeda')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Moeda local (opcional)</SectionLabel>
              <select
                {...register('moedaLocal')}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Mesma do orçamento</option>
                {CURRENCY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Interesses */}
          <div>
            <SectionLabel className="mb-1.5">Interesses</SectionLabel>
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_INTERESTS.map((item) => {
                const active = interesses.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs transition cursor-pointer',
                      active
                        ? 'bg-[var(--primary)] text-white'
                        : 'border border-[var(--border-card)] bg-[var(--bg-card)] text-[var(--text-secondary)]',
                    )}
                  >
                    {item}
                  </button>
                );
              })}
              {interesses
                .filter((i) => !SUGGESTED_INTERESTS.includes(i))
                .map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInterest(item)}
                    className="rounded-full bg-[var(--primary)] px-2.5 py-1 text-xs text-white cursor-pointer"
                  >
                    {item} ×
                  </button>
                ))}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={customInterest}
                onChange={(e) => setCustomInterest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addInterest();
                  }
                }}
                placeholder="Outro interesse..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addInterest}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Incluir
              </Button>
            </div>
          </div>

          {/* Participantes */}
          <div>
            <SectionLabel className="mb-1.5">Participantes</SectionLabel>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {participantes.map((person) => (
                <span
                  key={person}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-subtle)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                >
                  {person}
                  {participantes.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setParticipantes((prev) => prev.filter((p) => p !== person))}
                      aria-label={`Remover ${person}`}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={newParticipant}
                onChange={(e) => setNewParticipant(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addParticipant();
                  }
                }}
                placeholder="Adicionar participante..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addParticipant}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Objetivos</SectionLabel>
            <textarea
              rows={2}
              placeholder="O que você deseja viver ou conquistar nesta viagem..."
              {...register('objetivos')}
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isEditing ? 'Salvar alterações' : 'Criar viagem'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
