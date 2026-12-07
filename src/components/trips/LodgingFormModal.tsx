import { useEffect, useMemo, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  BOOKING_STATUS_LABELS,
  COMMON_LODGING_AMENITIES,
  LODGING_TYPE_OPTIONS,
  calculateLodgingNights,
  saveLodging,
} from '@/db/bookingActions';
import { searchPlacesOnline, type GeocodingResult } from '@/services/geocoding';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { BookingStatus, City, Lodging } from '@/types/models';
import { cn } from '@/utils/cn';

interface LodgingFormModalProps {
  open: boolean;
  tripId: string;
  lodging?: Lodging | null;
  tripInicio?: string;
  tripFim?: string;
  cities: City[];
  tripCityIds?: string[];
  onClose: () => void;
}

const CURRENCIES = ['BRL', 'USD', 'EUR', 'GBP', 'MXN'];

function splitIsoDateTime(iso?: string, fallbackDate = '', fallbackTime = '15:00') {
  if (!iso) return { date: fallbackDate, time: fallbackTime };
  const [datePart, timePart] = iso.split('T');
  return {
    date: datePart || fallbackDate,
    time: timePart ? timePart.slice(0, 5) : fallbackTime,
  };
}

export function LodgingFormModal({
  open,
  tripId,
  lodging,
  tripInicio,
  tripFim,
  cities,
  tripCityIds = [],
  onClose,
}: LodgingFormModalProps) {
  const isEditing = Boolean(lodging);

  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState<string>('Hostel');
  const [situacao, setSituacao] = useState<BookingStatus>('reservada');
  const [cityId, setCityId] = useState('');
  const [checkInDate, setCheckInDate] = useState('');
  const [checkInTime, setCheckInTime] = useState('15:00');
  const [checkOutDate, setCheckOutDate] = useState('');
  const [checkOutTime, setCheckOutTime] = useState('11:00');
  const [hospedesStr, setHospedesStr] = useState('2');
  const [endereco, setEndereco] = useState('');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [codigo, setCodigo] = useState('');
  const [valorStr, setValorStr] = useState('');
  const [moeda, setMoeda] = useState('BRL');
  const [comodidades, setComodidades] = useState<string[]>([]);
  const [seguranca, setSeguranca] = useState('');
  const [link, setLink] = useState('');
  const [pros, setPros] = useState('');
  const [contras, setContras] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [geoResults, setGeoResults] = useState<GeocodingResult[]>([]);
  const [saving, setSaving] = useState(false);

  const { tripCities, otherCities } = useMemo(() => {
    const tripSet = new Set(tripCityIds);
    const sorted = [...cities].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    return {
      tripCities: sorted.filter((c) => tripSet.has(c.id)),
      otherCities: sorted.filter((c) => !tripSet.has(c.id)),
    };
  }, [cities, tripCityIds]);

  useEffect(() => {
    if (!open) return;

    setGeoResults([]);
    if (lodging) {
      const ci = splitIsoDateTime(lodging.checkIn, tripInicio ?? '', '15:00');
      const co = splitIsoDateTime(lodging.checkOut, tripFim ?? tripInicio ?? '', '11:00');
      setNome(lodging.nome);
      setTipo(lodging.tipo ?? 'Hostel');
      setSituacao(lodging.situacao);
      setCityId(lodging.cityId ?? '');
      setCheckInDate(ci.date);
      setCheckInTime(ci.time);
      setCheckOutDate(co.date);
      setCheckOutTime(co.time);
      setHospedesStr(lodging.hospedes ? String(lodging.hospedes) : '');
      setEndereco(lodging.endereco ?? '');
      setLatStr(lodging.lat !== undefined ? String(lodging.lat) : '');
      setLonStr(lodging.lon !== undefined ? String(lodging.lon) : '');
      setCodigo(lodging.codigo ?? '');
      setValorStr(lodging.valor ? String(lodging.valor.valor) : '');
      setMoeda(lodging.valor?.moeda ?? 'BRL');
      setComodidades(lodging.comodidades ?? []);
      setSeguranca(lodging.seguranca ?? '');
      setLink(lodging.link ?? '');
      setPros(lodging.pros ?? '');
      setContras(lodging.contras ?? '');
      setObservacoes(lodging.observacoes ?? '');
      return;
    }

    const start = tripInicio ?? new Date().toISOString().slice(0, 10);
    setNome('');
    setTipo('Hostel');
    setSituacao('reservada');
    setCityId(tripCityIds[0] ?? '');
    setCheckInDate(start);
    setCheckInTime('15:00');
    setCheckOutDate(tripFim && tripFim >= start ? tripFim : start);
    setCheckOutTime('11:00');
    setHospedesStr('2');
    setEndereco('');
    setLatStr('');
    setLonStr('');
    setCodigo('');
    setValorStr('');
    setMoeda('BRL');
    setComodidades([]);
    setSeguranca('');
    setLink('');
    setPros('');
    setContras('');
    setObservacoes('');
  }, [open, lodging, tripInicio, tripFim, tripCityIds]);

  const liveNights = useMemo(
    () => (checkInDate && checkOutDate ? calculateLodgingNights(checkInDate, checkOutDate) : 0),
    [checkInDate, checkOutDate],
  );

  if (!open) return null;

  const toggleAmenity = (item: string) => {
    setComodidades((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  };

  const handleSearchAddress = async () => {
    const query = [endereco.trim() || nome.trim(), cities.find((c) => c.id === cityId)?.nome]
      .filter(Boolean)
      .join(' ');
    if (!query) {
      toast.info('Digite o nome ou endereço da hospedagem para buscar coordenadas.');
      return;
    }
    setSearchingAddress(true);
    try {
      const found = await searchPlacesOnline(query);
      setGeoResults(found);
      if (found.length === 0) {
        toast.info('Nenhum endereço encontrado no OpenStreetMap.');
      }
    } finally {
      setSearchingAddress(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      toast.error('Informe o nome da hospedagem.');
      return;
    }
    if (!checkInDate || !checkOutDate) {
      toast.error('Informe as datas de check-in e check-out.');
      return;
    }

    const parsedValue = Number(valorStr.replace(',', '.'));
    const parsedLat = latStr.trim() ? Number(latStr.replace(',', '.')) : undefined;
    const parsedLon = lonStr.trim() ? Number(lonStr.replace(',', '.')) : undefined;
    const parsedGuests = hospedesStr.trim() ? Number(hospedesStr) : undefined;

    setSaving(true);
    try {
      await saveLodging({
        id: lodging?.id,
        tripId,
        nome: nome.trim(),
        tipo,
        situacao,
        cityId: cityId || undefined,
        checkIn: `${checkInDate}T${checkInTime || '15:00'}:00`,
        checkOut: `${checkOutDate}T${checkOutTime || '11:00'}:00`,
        hospedes:
          parsedGuests && !Number.isNaN(parsedGuests) && parsedGuests > 0
            ? Math.round(parsedGuests)
            : undefined,
        endereco: endereco.trim() || undefined,
        lat: parsedLat !== undefined && !Number.isNaN(parsedLat) ? parsedLat : undefined,
        lon: parsedLon !== undefined && !Number.isNaN(parsedLon) ? parsedLon : undefined,
        codigo: codigo.trim() || undefined,
        valor:
          valorStr.trim() && !Number.isNaN(parsedValue) && parsedValue > 0
            ? { valor: parsedValue, moeda }
            : undefined,
        comodidades,
        seguranca: seguranca.trim() || undefined,
        link: link.trim() || undefined,
        pros: pros.trim() || undefined,
        contras: contras.trim() || undefined,
        observacoes: observacoes.trim() || undefined,
      });

      toast.success(isEditing ? 'Hospedagem atualizada.' : 'Hospedagem adicionada.');
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar a hospedagem.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-lodging-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <SectionLabel>Hospedagem da viagem</SectionLabel>
            <h2 id="modal-lodging-title" className="font-serif text-xl font-semibold">
              {isEditing ? 'Editar hospedagem' : 'Nova hospedagem'}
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block sm:col-span-2">
              <SectionLabel className="mb-1">Nome da hospedagem *</SectionLabel>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Hotel Central"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Tipo</SectionLabel>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {LODGING_TYPE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </label>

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
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Cidade</SectionLabel>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="">Sem cidade vinculada</option>
                {tripCities.length > 0 && (
                  <optgroup label="Destinos desta viagem">
                    {tripCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherCities.length > 0 && (
                  <optgroup label="Outras cidades do atlas">
                    {otherCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Hóspedes</SectionLabel>
              <input
                type="number"
                min={1}
                value={hospedesStr}
                onChange={(e) => setHospedesStr(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 sm:grid-cols-4">
            <label className="block">
              <SectionLabel className="mb-1">Check-in *</SectionLabel>
              <input
                type="date"
                required
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Hora check-in</SectionLabel>
              <input
                type="time"
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Check-out *</SectionLabel>
              <input
                type="date"
                required
                value={checkOutDate}
                onChange={(e) => setCheckOutDate(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Hora check-out</SectionLabel>
              <input
                type="time"
                value={checkOutTime}
                onChange={(e) => setCheckOutTime(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1.5 text-xs"
              />
            </label>
            <p className="col-span-full text-xs text-[var(--text-secondary)]">
              Estadia calculada:{' '}
              <strong>
                {liveNights} {liveNights === 1 ? 'noite' : 'noites'}
              </strong>
            </p>
          </div>

          <div className="space-y-2">
            <SectionLabel>Endereço e pin no mapa</SectionLabel>
            <div className="flex gap-2">
              <input
                type="text"
                value={endereco}
                onChange={(e) => setEndereco(e.target.value)}
                placeholder="Rua, bairro, número..."
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={searchingAddress}
                onClick={() => void handleSearchAddress()}
              >
                <Search className="h-3.5 w-3.5" />
                {searchingAddress ? 'Buscando…' : 'Buscar no mapa'}
              </Button>
            </div>

            {geoResults.length > 0 && (
              <ul className="max-h-36 overflow-y-auto divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)]">
                {geoResults.map((res) => (
                  <li key={res.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setEndereco(`${res.nome}${res.subtitulo ? ` — ${res.subtitulo}` : ''}`);
                        setLatStr(String(res.lat));
                        setLonStr(String(res.lon));
                        setGeoResults([]);
                      }}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--primary)]" />
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{res.nome}</p>
                        <p className="text-[11px] text-[var(--text-muted)]">{res.subtitulo}</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">Latitude</span>
                <input
                  type="text"
                  value={latStr}
                  onChange={(e) => setLatStr(e.target.value)}
                  placeholder="-0.2192"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                />
              </label>
              <label className="block">
                <span className="mb-0.5 block text-[11px] text-[var(--text-muted)]">Longitude</span>
                <input
                  type="text"
                  value={lonStr}
                  onChange={(e) => setLonStr(e.target.value)}
                  placeholder="-78.5048"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="block">
              <SectionLabel className="mb-1">Código reserva</SectionLabel>
              <input
                type="text"
                value={codigo}
                onChange={(e) => setCodigo(e.target.value.toUpperCase())}
                placeholder="Ex.: BK-4820"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm uppercase"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Valor total</SectionLabel>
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
            <label className="block">
              <SectionLabel className="mb-1">Segurança da região</SectionLabel>
              <input
                type="text"
                value={seguranca}
                onChange={(e) => setSeguranca(e.target.value)}
                placeholder="tranquila (pessoal)"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
            </label>
          </div>

          <div>
            <SectionLabel className="mb-1.5">Comodidades</SectionLabel>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_LODGING_AMENITIES.map((item) => {
                const active = comodidades.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAmenity(item)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer',
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                        : 'border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]',
                    )}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Link da reserva</SectionLabel>
            <input
              type="url"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
            />
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Pontos positivos (+)</SectionLabel>
              <textarea
                rows={2}
                value={pros}
                onChange={(e) => setPros(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Pontos negativos (−)</SectionLabel>
              <textarea
                rows={2}
                value={contras}
                onChange={(e) => setContras(e.target.value)}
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
              placeholder="Horário da recepção, código de entrada…"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] pt-3">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando…' : isEditing ? 'Salvar alterações' : 'Salvar hospedagem'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
