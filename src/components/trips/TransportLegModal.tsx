import { useEffect, useId, useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_LABELS,
  TRANSPORT_TYPE_LABELS,
  getAvailableTimeZones,
  saveTransportLeg,
} from '@/db/bookingActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { BookingStatus, TransportLeg, TransportType } from '@/types/models';
import { calculateFlightDurationMinutes, formatDurationMinutes } from '@/utils/format';

interface TransportLegModalProps {
  open: boolean;
  tripId: string;
  leg?: TransportLeg | null;
  tripInicio?: string;
  onClose: () => void;
}

interface ScaleDraft {
  iata: string;
  nome: string;
  duracaoMin: string;
}

const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'MXN'];

function splitIsoDateTime(iso?: string, fallbackDate = '', fallbackTime = '08:00') {
  if (!iso) return { date: fallbackDate, time: fallbackTime };
  const [datePart, timePart] = iso.split('T');
  return {
    date: datePart || fallbackDate,
    time: timePart ? timePart.slice(0, 5) : fallbackTime,
  };
}

export function TransportLegModal({
  open,
  tripId,
  leg,
  tripInicio,
  onClose,
}: TransportLegModalProps) {
  const isEditing = Boolean(leg);
  const tzListId = useId();
  const timeZones = useMemo(() => getAvailableTimeZones(), []);

  const [tipo, setTipo] = useState<TransportType>('voo');
  const [situacao, setSituacao] = useState<BookingStatus>('reservada');
  const [companhia, setCompanhia] = useState('');
  const [numero, setNumero] = useState('');
  const [origemNome, setOrigemNome] = useState('');
  const [origemIata, setOrigemIata] = useState('');
  const [origemTz, setOrigemTz] = useState('America/Sao_Paulo');
  const [destinoNome, setDestinoNome] = useState('');
  const [destinoIata, setDestinoIata] = useState('');
  const [destinoTz, setDestinoTz] = useState('America/Sao_Paulo');
  const [partidaDate, setPartidaDate] = useState('');
  const [partidaTime, setPartidaTime] = useState('08:00');
  const [chegadaDate, setChegadaDate] = useState('');
  const [chegadaTime, setChegadaTime] = useState('10:00');
  const [escalas, setEscalas] = useState<ScaleDraft[]>([]);
  const [localizador, setLocalizador] = useState('');
  const [valorStr, setValorStr] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [trasladoPartida, setTrasladoPartida] = useState('');
  const [trasladoChegada, setTrasladoChegada] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;

    if (leg) {
      const p = splitIsoDateTime(leg.partidaISO, tripInicio ?? '', '08:00');
      const c = splitIsoDateTime(leg.chegadaISO, tripInicio ?? '', '10:00');
      setTipo(leg.tipo);
      setSituacao(leg.situacao);
      setCompanhia(leg.companhia);
      setNumero(leg.numero);
      setOrigemNome(leg.origem.nome);
      setOrigemIata(leg.origem.iata ?? '');
      setOrigemTz(leg.origem.tz);
      setDestinoNome(leg.destino.nome);
      setDestinoIata(leg.destino.iata ?? '');
      setDestinoTz(leg.destino.tz);
      setPartidaDate(p.date);
      setPartidaTime(p.time);
      setChegadaDate(c.date);
      setChegadaTime(c.time);
      setEscalas(
        (leg.escalas ?? []).map((s) => ({
          iata: s.iata ?? '',
          nome: s.nome,
          duracaoMin: s.duracaoMin !== undefined ? String(s.duracaoMin) : '',
        })),
      );
      setLocalizador(leg.localizador ?? '');
      setValorStr(leg.valor ? String(leg.valor.valor) : '');
      setMoeda(leg.valor?.moeda ?? 'BRL');
      setTrasladoPartida(leg.trasladoPartida ?? '');
      setTrasladoChegada(leg.trasladoChegada ?? '');
      setObservacoes(leg.observacoes ?? '');
      return;
    }

    const baseDate = tripInicio ?? new Date().toISOString().slice(0, 10);
    setTipo('voo');
    setSituacao('reservada');
    setCompanhia('');
    setNumero('');
    setOrigemNome('');
    setOrigemIata('');
    setOrigemTz('America/Sao_Paulo');
    setDestinoNome('');
    setDestinoIata('');
    setDestinoTz('America/Sao_Paulo');
    setPartidaDate(baseDate);
    setPartidaTime('08:00');
    setChegadaDate(baseDate);
    setChegadaTime('10:00');
    setEscalas([]);
    setLocalizador('');
    setValorStr('');
    setMoeda('BRL');
    setTrasladoPartida('');
    setTrasladoChegada('');
    setObservacoes('');
  }, [open, leg, tripInicio]);

  const liveDuration = useMemo(() => {
    if (!partidaDate || !partidaTime || !chegadaDate || !chegadaTime) return null;
    return calculateFlightDurationMinutes(
      `${partidaDate}T${partidaTime}:00`,
      origemTz,
      `${chegadaDate}T${chegadaTime}:00`,
      destinoTz,
    );
  }, [partidaDate, partidaTime, chegadaDate, chegadaTime, origemTz, destinoTz]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companhia.trim() || !origemNome.trim() || !destinoNome.trim()) {
      toast.error('Preencha companhia, origem e destino.');
      return;
    }
    if (!partidaDate || !chegadaDate) {
      toast.error('Informe as datas de partida e chegada.');
      return;
    }

    const parsedValue = Number(valorStr.replace(',', '.'));
    setSaving(true);
    try {
      await saveTransportLeg({
        id: leg?.id,
        tripId,
        tipo,
        situacao,
        companhia: companhia.trim(),
        numero: numero.trim(),
        origem: {
          iata: origemIata.trim() || undefined,
          nome: origemNome.trim(),
          tz: origemTz.trim(),
        },
        destino: {
          iata: destinoIata.trim() || undefined,
          nome: destinoNome.trim(),
          tz: destinoTz.trim(),
        },
        partidaISO: `${partidaDate}T${partidaTime || '00:00'}:00`,
        chegadaISO: `${chegadaDate}T${chegadaTime || '00:00'}:00`,
        escalas: escalas
          .filter((s) => s.nome.trim().length > 0)
          .map((s) => ({
            iata: s.iata.trim() || undefined,
            nome: s.nome.trim(),
            duracaoMin: s.duracaoMin ? Number(s.duracaoMin) : undefined,
          })),
        localizador: localizador.trim() || undefined,
        valor:
          valorStr.trim() && !Number.isNaN(parsedValue) && parsedValue > 0
            ? { valor: parsedValue, moeda }
            : undefined,
        trasladoPartida: trasladoPartida.trim() || undefined,
        trasladoChegada: trasladoChegada.trim() || undefined,
        observacoes: observacoes.trim() || undefined,
      });

      toast.success(isEditing ? 'Trecho atualizado.' : 'Trecho adicionado ao transporte.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar o trecho.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-transport-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <SectionLabel>Transporte da viagem</SectionLabel>
            <h2 id="modal-transport-title" className="font-serif text-xl font-semibold">
              {isEditing ? 'Editar trecho' : 'Novo trecho'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <datalist id={tzListId}>
          {timeZones.map((tz) => (
            <option key={tz} value={tz} />
          ))}
        </datalist>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block">
              <SectionLabel className="mb-1">Tipo</SectionLabel>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TransportType)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {Object.entries(TRANSPORT_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block sm:col-span-2">
              <SectionLabel className="mb-1">Companhia *</SectionLabel>
              <input
                type="text"
                required
                value={companhia}
                onChange={(e) => setCompanhia(e.target.value)}
                placeholder="Ex.: Avianca, LATAM, Cruz del Sur"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Número / linha</SectionLabel>
              <input
                type="text"
                value={numero}
                onChange={(e) => setNumero(e.target.value)}
                placeholder="Ex.: AV 146"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5 sm:grid-cols-2">
            <div className="space-y-2.5">
              <SectionLabel>Origem (horário local)</SectionLabel>
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Cidade / aeroporto *
                  </span>
                  <input
                    type="text"
                    required
                    value={origemNome}
                    onChange={(e) => setOrigemNome(e.target.value)}
                    placeholder="Rio de Janeiro"
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">IATA</span>
                  <input
                    type="text"
                    maxLength={5}
                    value={origemIata}
                    onChange={(e) => setOrigemIata(e.target.value.toUpperCase())}
                    placeholder="GIG"
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-sm uppercase"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                  Fuso horário IANA de origem *
                </span>
                <input
                  type="text"
                  list={tzListId}
                  required
                  value={origemTz}
                  onChange={(e) => setOrigemTz(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Data partida *
                  </span>
                  <input
                    type="date"
                    required
                    value={partidaDate}
                    onChange={(e) => setPartidaDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Hora partida *
                  </span>
                  <input
                    type="time"
                    required
                    value={partidaTime}
                    onChange={(e) => setPartidaTime(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2.5">
              <SectionLabel>Destino (horário local)</SectionLabel>
              <div className="grid grid-cols-3 gap-2">
                <label className="col-span-2 block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Cidade / aeroporto *
                  </span>
                  <input
                    type="text"
                    required
                    value={destinoNome}
                    onChange={(e) => setDestinoNome(e.target.value)}
                    placeholder="Quito"
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">IATA</span>
                  <input
                    type="text"
                    maxLength={5}
                    value={destinoIata}
                    onChange={(e) => setDestinoIata(e.target.value.toUpperCase())}
                    placeholder="UIO"
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-sm uppercase"
                  />
                </label>
              </div>
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                  Fuso horário IANA de destino *
                </span>
                <input
                  type="text"
                  list={tzListId}
                  required
                  value={destinoTz}
                  onChange={(e) => setDestinoTz(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Data chegada *
                  </span>
                  <input
                    type="date"
                    required
                    value={chegadaDate}
                    onChange={(e) => setChegadaDate(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">
                    Hora chegada *
                  </span>
                  <input
                    type="time"
                    required
                    value={chegadaTime}
                    onChange={(e) => setChegadaTime(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
                  />
                </label>
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--text-secondary)]">
            Duração real calculada entre fusos:{' '}
            {liveDuration !== null ? (
              <strong className="text-[var(--primary)]">
                {formatDurationMinutes(liveDuration)}
              </strong>
            ) : (
              <span className="text-[var(--chip-alert-fg)]">
                Chegada deve ser posterior à partida nos fusos informados
              </span>
            )}
          </p>

          {/* Escalas */}
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] p-3">
            <div className="flex items-center justify-between">
              <SectionLabel>Escalas ({escalas.length})</SectionLabel>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setEscalas((prev) => [...prev, { iata: '', nome: '', duracaoMin: '' }])}
              >
                <Plus className="h-3.5 w-3.5" />
                Adicionar escala
              </Button>
            </div>
            {escalas.map((scale, idx) => (
              <div key={idx} className="grid grid-cols-12 items-center gap-2">
                <input
                  type="text"
                  maxLength={5}
                  value={scale.iata}
                  onChange={(e) =>
                    setEscalas((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, iata: e.target.value.toUpperCase() } : item,
                      ),
                    )
                  }
                  placeholder="BOG"
                  aria-label={`IATA escala ${idx + 1}`}
                  className="col-span-2 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-xs uppercase"
                />
                <input
                  type="text"
                  value={scale.nome}
                  onChange={(e) =>
                    setEscalas((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, nome: e.target.value } : item)),
                    )
                  }
                  placeholder="Cidade / aeroporto da escala"
                  aria-label={`Nome escala ${idx + 1}`}
                  className="col-span-6 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2.5 py-1 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={scale.duracaoMin}
                  onChange={(e) =>
                    setEscalas((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, duracaoMin: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Min"
                  aria-label={`Duração escala ${idx + 1}`}
                  className="col-span-3 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setEscalas((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remover escala ${idx + 1}`}
                  className="col-span-1 flex justify-center rounded p-1 text-[var(--chip-alert-fg)] hover:bg-[var(--chip-alert-bg)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block">
              <SectionLabel className="mb-1">Situação</SectionLabel>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as BookingStatus)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {Object.entries(BOOKING_STATUS_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Localizador</SectionLabel>
              <input
                type="text"
                value={localizador}
                onChange={(e) => setLocalizador(e.target.value.toUpperCase())}
                placeholder="ABC123"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm uppercase"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Valor</SectionLabel>
              <input
                type="number"
                step="0.01"
                min="0"
                value={valorStr}
                onChange={(e) => setValorStr(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Moeda</SectionLabel>
              <select
                value={moeda}
                onChange={(e) => setMoeda(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Traslado na partida</SectionLabel>
              <input
                type="text"
                value={trasladoPartida}
                onChange={(e) => setTrasladoPartida(e.target.value)}
                placeholder="Ex.: Uber até o aeroporto (40 min)"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Traslado na chegada</SectionLabel>
              <input
                type="text"
                value={trasladoChegada}
                onChange={(e) => setTrasladoChegada(e.target.value)}
                placeholder="Ex.: Transfer do hostel na saída"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Observações</SectionLabel>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Franquia de bagagem, assento, terminal…"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando…' : isEditing ? 'Salvar alterações' : 'Salvar trecho'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
