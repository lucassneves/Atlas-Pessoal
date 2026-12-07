import { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import {
  ACTIVITY_STATUS_LABELS,
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  TRANSPORT_MODE_OPTIONS,
  saveActivity,
} from '@/db/placeActivityActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  Activity,
  ActivityStatus,
  City,
  DiaSemana,
  PlaceCategory,
  PlacePriority,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { DIA_SEMANA_ORDER, DIA_SEMANA_SHORT } from '@/utils/operatingHours';
import type { TripDayOption } from '@/utils/tripDays';

interface ActivityFormModalProps {
  open: boolean;
  tripId: string;
  activity?: Activity | null;
  defaultDate?: string;
  defaultCityId?: string;
  cities: City[];
  dayOptions: TripDayOption[];
  onClose: () => void;
}

function calcMinutesBetweenTimes(start?: string, end?: string): number | undefined {
  if (!start || !end) return undefined;
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if ([sh, sm, eh, em].some(Number.isNaN)) return undefined;
  const diff = eh * 60 + em - (sh * 60 + sm);
  return diff >= 0 ? diff : undefined;
}

export function ActivityFormModal({
  open,
  tripId,
  activity,
  defaultDate,
  defaultCityId,
  cities,
  dayOptions,
  onClose,
}: ActivityFormModalProps) {
  const isEditing = Boolean(activity);

  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState<PlaceCategory>('atracao');
  const [prioridade, setPrioridade] = useState<PlacePriority>('opcional');
  const [situacao, setSituacao] = useState<ActivityStatus>('planejada');
  const [cityId, setCityId] = useState('');
  const [data, setData] = useState('');
  const [periodo, setPeriodo] = useState<'manha' | 'tarde' | 'noite' | ''>('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [duracaoStr, setDuracaoStr] = useState('');
  const [horarioGeral, setHorarioGeral] = useState('');
  const [diasFecha, setDiasFecha] = useState<DiaSemana[]>([]);
  const [fechaFeriados, setFechaFeriados] = useState(false);
  const [boaParaChuva, setBoaParaChuva] = useState(false);
  const [origemDesloc, setOrigemDesloc] = useState('');
  const [meioDesloc, setMeioDesloc] = useState('Aplicativo de transporte');
  const [minDeslocStr, setMinDeslocStr] = useState('');
  const [saving, setSaving] = useState(false);

  const sortedCities = useMemo(
    () => [...cities].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [cities],
  );

  useEffect(() => {
    if (!open) return;

    if (activity) {
      setTitulo(activity.titulo);
      setCategoria(activity.categoria);
      setPrioridade(activity.prioridade);
      setSituacao(activity.situacao);
      setCityId(activity.cityId ?? '');
      setData(activity.data ?? '');
      setPeriodo(activity.periodo ?? '');
      setInicio(activity.inicio ?? '');
      setFim(activity.fim ?? '');
      setDuracaoStr(activity.duracaoMin !== undefined ? String(activity.duracaoMin) : '');
      setHorarioGeral(activity.horario?.geral ?? '');
      setDiasFecha(activity.diasFecha ?? []);
      setFechaFeriados(Boolean(activity.fechaFeriados));
      setBoaParaChuva(Boolean(activity.boaParaChuva));
      setOrigemDesloc(activity.deslocamento?.origem ?? '');
      setMeioDesloc(activity.deslocamento?.meio ?? 'Aplicativo de transporte');
      setMinDeslocStr(
        activity.deslocamento?.minutos !== undefined ? String(activity.deslocamento.minutos) : '',
      );
      return;
    }

    setTitulo('');
    setCategoria('atracao');
    setPrioridade('opcional');
    setSituacao('planejada');
    setCityId(defaultCityId ?? '');
    setData(defaultDate ?? '');
    setPeriodo('');
    setInicio('');
    setFim('');
    setDuracaoStr('');
    setHorarioGeral('');
    setDiasFecha([]);
    setFechaFeriados(false);
    setBoaParaChuva(false);
    setOrigemDesloc('');
    setMeioDesloc('Aplicativo de transporte');
    setMinDeslocStr('');
  }, [open, activity, defaultDate, defaultCityId]);

  if (!open) return null;

  const handleTimeChange = (nextInicio: string, nextFim: string) => {
    setInicio(nextInicio);
    setFim(nextFim);
    const calc = calcMinutesBetweenTimes(nextInicio, nextFim);
    if (calc !== undefined) {
      setDuracaoStr(String(calc));
    }
  };

  const toggleClosedDay = (day: DiaSemana) => {
    setDiasFecha((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const submitWithDraft = async (rascunho: boolean) => {
    if (!titulo.trim()) {
      toast.error('Informe o título da atividade.');
      return;
    }

    const duracaoMin = duracaoStr.trim() ? Number(duracaoStr.trim()) : undefined;
    const minDesloc = minDeslocStr.trim() ? Number(minDeslocStr.trim()) : undefined;

    setSaving(true);
    try {
      await saveActivity({
        id: activity?.id,
        tripId,
        placeId: activity?.placeId,
        titulo: titulo.trim(),
        categoria,
        prioridade,
        situacao,
        cityId: cityId || undefined,
        data: data || undefined,
        periodo: !inicio && periodo ? periodo : undefined,
        inicio: inicio || undefined,
        fim: fim || undefined,
        duracaoMin: duracaoMin !== undefined && !Number.isNaN(duracaoMin) ? duracaoMin : undefined,
        horario: horarioGeral.trim() ? { geral: horarioGeral.trim() } : activity?.horario,
        diasFecha,
        fechaFeriados,
        deslocamento: origemDesloc.trim()
          ? {
              origem: origemDesloc.trim(),
              meio: meioDesloc,
              minutos:
                minDesloc !== undefined && !Number.isNaN(minDesloc) ? minDesloc : undefined,
            }
          : undefined,
        boaParaChuva,
        rascunho,
      });

      toast.success(rascunho ? 'Atividade salva como rascunho.' : 'Atividade salva no roteiro.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar atividade.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-activity-form-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="modal-activity-form-title"
            className="font-serif text-xl font-semibold text-[var(--text-primary)]"
          >
            {isEditing ? 'Editar atividade' : 'Nova atividade'}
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

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitWithDraft(false);
          }}
          className="space-y-4"
        >
          <label className="block">
            <SectionLabel className="mb-1">Título *</SectionLabel>
            <input
              type="text"
              required
              autoFocus
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Ex.: Jardín Botánico"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <SectionLabel className="mb-1">Categoria</SectionLabel>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as PlaceCategory)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {(Object.entries(PLACE_CATEGORY_LABELS) as [PlaceCategory, string][]).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Prioridade</SectionLabel>
              <select
                value={prioridade}
                onChange={(e) => setPrioridade(e.target.value as PlacePriority)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {(Object.entries(PLACE_PRIORITY_LABELS) as [PlacePriority, string][]).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Situação</SectionLabel>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as ActivityStatus)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {(Object.entries(ACTIVITY_STATUS_LABELS) as [ActivityStatus, string][]).map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Cidade</SectionLabel>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Sem cidade especificada</option>
                {sortedCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Dia / Data</SectionLabel>
              {dayOptions.length > 0 ? (
                <select
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  <option value="">Sem data (Ideias sem data)</option>
                  {dayOptions.map((d) => (
                    <option key={d.dateISO} value={d.dateISO}>
                      {d.shortLabel}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="date"
                  value={data}
                  onChange={(e) => setData(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              )}
              <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">
                Sem data: ficará em &apos;Ideias sem data&apos;.
              </span>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block">
              <SectionLabel className="mb-1">Período</SectionLabel>
              <select
                value={periodo}
                onChange={(e) =>
                  setPeriodo(e.target.value as 'manha' | 'tarde' | 'noite' | '')
                }
                disabled={Boolean(inicio)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-2 text-xs disabled:opacity-50"
              >
                <option value="">—</option>
                <option value="manha">Manhã</option>
                <option value="tarde">Tarde</option>
                <option value="noite">Noite</option>
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Início</SectionLabel>
              <input
                type="time"
                value={inicio}
                onChange={(e) => handleTimeChange(e.target.value, fim)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Término</SectionLabel>
              <input
                type="time"
                value={fim}
                onChange={(e) => handleTimeChange(inicio, e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Duração (min)</SectionLabel>
              <input
                type="number"
                min={0}
                value={duracaoStr}
                onChange={(e) => setDuracaoStr(e.target.value)}
                placeholder="90"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1.5 text-sm"
              />
            </label>
          </div>

          {/* Como chegar */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <SectionLabel>Como chegar (deslocamento)</SectionLabel>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={origemDesloc}
                onChange={(e) => setOrigemDesloc(e.target.value)}
                placeholder="Saindo de (ex.: Hotel Central)"
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
              <select
                value={meioDesloc}
                onChange={(e) => setMeioDesloc(e.target.value)}
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              >
                {TRANSPORT_MODE_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                value={minDeslocStr}
                onChange={(e) => setMinDeslocStr(e.target.value)}
                placeholder="Minutos (ex.: 15)"
                className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
            </div>
          </div>

          {/* Horário e fechamento */}
          <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <label className="block">
              <SectionLabel className="mb-1">Horário de funcionamento</SectionLabel>
              <input
                type="text"
                value={horarioGeral}
                onChange={(e) => setHorarioGeral(e.target.value)}
                placeholder="Ex.: 09:00–18:00"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
            </label>

            <div>
              <SectionLabel className="mb-1">Dias em que fecha</SectionLabel>
              <div className="flex flex-wrap gap-1.5">
                {DIA_SEMANA_ORDER.map((day) => {
                  const closed = diasFecha.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleClosedDay(day)}
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-xs transition cursor-pointer',
                        closed
                          ? 'bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]'
                          : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)]',
                      )}
                    >
                      {DIA_SEMANA_SHORT[day]}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setFechaFeriados((prev) => !prev)}
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs transition cursor-pointer',
                    fechaFeriados
                      ? 'bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]'
                      : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)]',
                  )}
                >
                  Feriados
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={boaParaChuva}
                onChange={(e) => setBoaParaChuva(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Boa para chuva
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => void submitWithDraft(true)}
            >
              Salvar como rascunho
            </Button>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              Salvar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
