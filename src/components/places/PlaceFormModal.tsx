import { useEffect, useMemo, useState } from 'react';
import { Palette, RotateCcw, Search, Tag, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  CATEGORY_PIN_DEFAULTS,
  PIN_COLOR_PALETTE,
  PIN_ICON_MAP,
  PIN_ICON_VALUES,
  SUGGESTED_PIN_GROUPS,
  resolvePlacePinStyle,
} from '@/config/pinCatalog';
import {
  PLACE_CATEGORY_LABELS,
  PLACE_PRIORITY_LABELS,
  PLACE_STATUS_LABELS,
  savePlace,
} from '@/db/placeActivityActions';
import { searchPlacesOnline, type GeocodingResult } from '@/services/geocoding';
import { PlacePinBadge } from '@/components/places/PlacePinBadge';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type {
  Activity,
  City,
  Country,
  DiaSemana,
  PinIconKey,
  Place,
  PlaceCategory,
  PlacePriority,
  PlaceStatus,
  Trip,
  TripDestination,
} from '@/types/models';
import { cn } from '@/utils/cn';
import { DIA_SEMANA_ORDER, DIA_SEMANA_SHORT } from '@/utils/operatingHours';
import { buildTripDayOptions } from '@/utils/tripDays';

interface PlaceFormModalProps {
  open: boolean;
  place?: Place | null;
  initialCoords?: { lat: number; lon: number };
  initialCountryIso2?: string;
  initialCityName?: string;
  initialName?: string;
  initialTripId?: string;
  existingGroups?: string[];
  countries: Country[];
  cities: City[];
  trips: Trip[];
  destinations: TripDestination[];
  activities: Activity[];
  onClose: () => void;
  onSaved?: (place: Place) => void;
}

const CURRENCY_OPTIONS = ['BRL', 'USD', 'EUR', 'GBP', 'MXN', 'PEN', 'CLP', 'COP'];

export function PlaceFormModal({
  open,
  place,
  initialCoords,
  initialCountryIso2,
  initialCityName,
  initialName,
  initialTripId,
  existingGroups = [],
  countries,
  cities,
  trips,
  destinations,
  activities,
  onClose,
  onSaved,
}: PlaceFormModalProps) {
  const isEditing = Boolean(place);

  const [destSearch, setDestSearch] = useState('');
  const [destResults, setDestResults] = useState<GeocodingResult[]>([]);
  const [searchingDest, setSearchingDest] = useState(false);

  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [countryIso2, setCountryIso2] = useState('BR');
  const [cityId, setCityId] = useState('');
  const [cityName, setCityName] = useState('');
  const [nome, setNome] = useState('');
  const [categoria, setCategoria] = useState<PlaceCategory>('atracao');
  const [situacao, setSituacao] = useState<PlaceStatus>('quero_conhecer');
  const [prioridade, setPrioridade] = useState<PlacePriority>('opcional');
  const [tripId, setTripId] = useState('');
  const [itineraryDate, setItineraryDate] = useState('__none__');
  const [costStr, setCostStr] = useState('');
  const [costCurrency, setCostCurrency] = useState('BRL');
  const [horarioGeral, setHorarioGeral] = useState('');
  const [diasFecha, setDiasFecha] = useState<DiaSemana[]>([]);
  const [fechaFeriados, setFechaFeriados] = useState(false);
  const [sameHoursEveryDay, setSameHoursEveryDay] = useState(true);
  const [horarioPorDia, setHorarioPorDia] = useState<Partial<Record<DiaSemana, string>>>({});
  const [boaParaChuva, setBoaParaChuva] = useState(false);
  const [grupo, setGrupo] = useState('');
  const [pinColor, setPinColor] = useState('');
  const [pinIcon, setPinIcon] = useState<PinIconKey | ''>('');
  const [observacoes, setObservacoes] = useState('');
  const [linksText, setLinksText] = useState('');
  const [saving, setSaving] = useState(false);

  const quickGroups = useMemo(() => {
    const merged = new Set<string>();
    for (const g of existingGroups) {
      const clean = g.trim();
      if (clean) merged.add(clean);
    }
    for (const g of SUGGESTED_PIN_GROUPS) {
      merged.add(g);
    }
    return Array.from(merged);
  }, [existingGroups]);

  const pinPreviewStyle = useMemo(
    () =>
      resolvePlacePinStyle({
        categoria,
        pinColor: pinColor || undefined,
        pinIcon: pinIcon || undefined,
      }),
    [categoria, pinColor, pinIcon],
  );

  const countryCities = useMemo(
    () =>
      cities
        .filter((c) => c.countryIso2 === countryIso2)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [cities, countryIso2],
  );

  const selectedTrip = useMemo(() => trips.find((t) => t.id === tripId), [trips, tripId]);

  const tripDayOptions = useMemo(
    () => buildTripDayOptions(selectedTrip, destinations, cities),
    [selectedTrip, destinations, cities],
  );

  useEffect(() => {
    if (!open) return;
    setDestSearch('');
    setDestResults([]);

    if (place) {
      const linkedAct = place.activityId
        ? activities.find((a) => a.id === place.activityId)
        : undefined;
      const cityObj = place.cityId ? cities.find((c) => c.id === place.cityId) : undefined;
      const hasPerDay = Boolean(
        place.horario?.porDia && Object.keys(place.horario.porDia).length > 0,
      );

      setLatStr(String(place.lat));
      setLonStr(String(place.lon));
      setCountryIso2(place.countryIso2);
      setCityId(place.cityId ?? '');
      setCityName(cityObj?.nome ?? '');
      setNome(place.nome);
      setCategoria(place.categoria);
      setSituacao(place.situacao);
      setPrioridade(place.prioridade);
      setTripId(place.tripId ?? '');
      setItineraryDate(linkedAct ? linkedAct.data ?? 'sem_data' : '__none__');
      setCostStr(place.custo ? String(place.custo.valor) : '');
      setCostCurrency(place.custo?.moeda ?? 'BRL');
      setHorarioGeral(place.horario?.geral ?? '');
      setDiasFecha(place.diasFecha ?? []);
      setFechaFeriados(Boolean(place.fechaFeriados));
      setSameHoursEveryDay(!hasPerDay);
      setHorarioPorDia(place.horario?.porDia ?? {});
      setBoaParaChuva(Boolean(place.boaParaChuva));
      setGrupo(place.grupo ?? '');
      setPinColor(place.pinColor ?? '');
      setPinIcon(place.pinIcon ?? '');
      setObservacoes(place.observacoes ?? '');
      setLinksText(place.links.join('\n'));
      return;
    }

    const iso = initialCountryIso2 || 'BR';
    const matchingCity = initialCityName
      ? cities.find(
          (c) =>
            c.countryIso2 === iso &&
            c.nome.toLowerCase() === initialCityName.trim().toLowerCase(),
        )
      : undefined;

    setLatStr(initialCoords ? String(initialCoords.lat) : '');
    setLonStr(initialCoords ? String(initialCoords.lon) : '');
    setCountryIso2(iso);
    setCityId(matchingCity?.id ?? '');
    setCityName(matchingCity?.nome ?? initialCityName ?? '');
    setNome(initialName ?? '');
    setCategoria('atracao');
    setSituacao('quero_conhecer');
    setPrioridade('opcional');
    setTripId(initialTripId ?? '');
    setItineraryDate('__none__');
    setCostStr('');
    setCostCurrency('USD');
    setHorarioGeral('');
    setDiasFecha([]);
    setFechaFeriados(false);
    setSameHoursEveryDay(true);
    setHorarioPorDia({});
    setBoaParaChuva(false);
    setGrupo('');
    setPinColor('');
    setPinIcon('');
    setObservacoes('');
    setLinksText('');
  }, [
    open,
    place,
    initialCoords,
    initialCountryIso2,
    initialCityName,
    initialName,
    initialTripId,
    cities,
    activities,
  ]);

  if (!open) return null;

  const handleSearchDestination = async () => {
    if (!destSearch.trim()) return;
    setSearchingDest(true);
    const results = await searchPlacesOnline(destSearch);
    setDestResults(results);
    if (results.length === 0) {
      toast.info('Nenhum resultado encontrado (verifique a conexão).');
    }
    setSearchingDest(false);
  };

  const applyGeocodingResult = (res: GeocodingResult) => {
    setLatStr(String(res.lat));
    setLonStr(String(res.lon));
    if (res.countryIso2 && countries.some((c) => c.iso2 === res.countryIso2)) {
      setCountryIso2(res.countryIso2);
    }
    if (res.city) {
      const existing = cities.find(
        (c) =>
          (!res.countryIso2 || c.countryIso2 === res.countryIso2) &&
          c.nome.toLowerCase() === res.city!.toLowerCase(),
      );
      setCityId(existing?.id ?? '');
      setCityName(existing?.nome ?? res.city);
    }
    if (!nome.trim()) {
      setNome(res.nome);
    }
    setDestResults([]);
  };

  const toggleClosedDay = (day: DiaSemana) => {
    setDiasFecha((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(latStr.trim().replace(',', '.'));
    const lon = Number(lonStr.trim().replace(',', '.'));
    if (Number.isNaN(lat) || Number.isNaN(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      toast.error('Informe coordenadas válidas para o lugar.');
      return;
    }
    if (!nome.trim()) {
      toast.error('Informe o nome do lugar.');
      return;
    }

    const parsedCost = costStr.trim() ? Number(costStr.trim().replace(',', '.')) : undefined;
    if (parsedCost !== undefined && (Number.isNaN(parsedCost) || parsedCost < 0)) {
      toast.error('Valor de ingresso/custo inválido.');
      return;
    }

    const links = linksText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      const saved = await savePlace({
        id: place?.id,
        nome: nome.trim(),
        lat,
        lon,
        countryIso2,
        cityId: cityId || undefined,
        cityName: !cityId && cityName.trim() ? cityName.trim() : undefined,
        categoria,
        situacao,
        prioridade,
        tripId: tripId || undefined,
        itineraryDate: tripId ? itineraryDate : '__none__',
        custo:
          parsedCost !== undefined && parsedCost > 0
            ? { valor: parsedCost, moeda: costCurrency }
            : undefined,
        horario: {
          geral: horarioGeral.trim() || undefined,
          porDia: sameHoursEveryDay ? undefined : horarioPorDia,
        },
        diasFecha,
        fechaFeriados,
        boaParaChuva,
        observacoes: observacoes.trim() || undefined,
        links,
        pinColor: pinColor || undefined,
        pinIcon: pinIcon || undefined,
        grupo: grupo.trim() || undefined,
      });

      toast.success(`Lugar "${saved.nome}" salvo.`);
      onSaved?.(saved);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar lugar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-place-form-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-2xl overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              id="modal-place-form-title"
              className="font-serif text-xl font-semibold text-[var(--text-primary)]"
            >
              {isEditing ? 'Editar lugar' : 'Novo lugar'}
            </h2>
            {latStr && lonStr && (
              <p className="text-xs text-[var(--text-muted)]">
                Coordenadas: {latStr}, {lonStr}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Busca rápida de destino */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
            <SectionLabel className="mb-1">Buscar destino (opcional)</SectionLabel>
            <div className="flex gap-2">
              <input
                type="text"
                value={destSearch}
                onChange={(e) => setDestSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleSearchDestination();
                  }
                }}
                placeholder="Ex.: Itália, Bahia, Lisboa. Cidades novas podem ser procuradas na internet"
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleSearchDestination()}
                disabled={searchingDest}
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                {searchingDest ? 'Buscando…' : 'Buscar'}
              </Button>
            </div>
            {destResults.length > 0 && (
              <ul className="mt-2 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-xs">
                {destResults.map((res) => (
                  <li key={res.id}>
                    <button
                      type="button"
                      onClick={() => applyGeocodingResult(res)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{res.nome}</span>
                      <span className="text-[11px] text-[var(--text-muted)]">{res.subtitulo}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">País</SectionLabel>
              <select
                value={countryIso2}
                onChange={(e) => {
                  setCountryIso2(e.target.value);
                  setCityId('');
                }}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {countries.map((c) => (
                  <option key={c.iso2} value={c.iso2}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <SectionLabel className="mb-1">Cidade ou região</SectionLabel>
              <div className="space-y-1.5">
                {countryCities.length > 0 && (
                  <select
                    value={cityId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setCityId(nextId);
                      const found = countryCities.find((c) => c.id === nextId);
                      if (found) setCityName(found.nome);
                    }}
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                  >
                    <option value="">Outra / digitar abaixo</option>
                    {countryCities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                )}
                {!cityId && (
                  <input
                    type="text"
                    value={cityName}
                    onChange={(e) => setCityName(e.target.value)}
                    placeholder="Nome da cidade (opcional)"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-xs"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <SectionLabel className="mb-1">Nome *</SectionLabel>
              <input
                type="text"
                required
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Teleférico Quito"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              />
            </label>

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
              <SectionLabel className="mb-1">Situação</SectionLabel>
              <select
                value={situacao}
                onChange={(e) => setSituacao(e.target.value as PlaceStatus)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                {(Object.entries(PLACE_STATUS_LABELS) as [PlaceStatus, string][]).map(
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
              <SectionLabel className="mb-1">Viagem</SectionLabel>
              <select
                value={tripId}
                onChange={(e) => {
                  setTripId(e.target.value);
                  if (!e.target.value) setItineraryDate('__none__');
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
          </div>

          {tripId && (
            <label className="block">
              <SectionLabel className="mb-1">No roteiro da viagem</SectionLabel>
              <select
                value={itineraryDate}
                onChange={(e) => setItineraryDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
              >
                <option value="__none__">Não vincular a um dia do roteiro</option>
                {tripDayOptions.map((d) => (
                  <option key={d.dateISO} value={d.dateISO}>
                    {d.shortLabel}
                  </option>
                ))}
                <option value="sem_data">Ideias sem data</option>
              </select>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                O lugar vira uma atividade do roteiro, ligada a este pin.
              </p>
            </label>
          )}

          {/* Estilo do pin e organização */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <PlacePinBadge
                  size="md"
                  categoria={categoria}
                  pinColor={pinColor || undefined}
                  pinIcon={pinIcon || undefined}
                />
                <div>
                  <SectionLabel className="flex items-center gap-1">
                    <Palette className="h-3 w-3" aria-hidden="true" />
                    Estilo do pin e organização
                  </SectionLabel>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Padrão de {CATEGORY_PIN_DEFAULTS[categoria].label}
                    {pinPreviewStyle.isCustom ? ' · personalizado' : ''}
                    {grupo.trim() ? ` · ${grupo.trim()}` : ''}
                  </p>
                </div>
              </div>

              {(pinColor || pinIcon) && (
                <button
                  type="button"
                  onClick={() => {
                    setPinColor('');
                    setPinIcon('');
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Restaurar padrão da categoria
                </button>
              )}
            </div>

            <div>
              <label className="block">
                <SectionLabel className="mb-1 flex items-center gap-1">
                  <Tag className="h-3 w-3" aria-hidden="true" />
                  Coleção / finalidade (opcional)
                </SectionLabel>
                <input
                  type="text"
                  list="pin-groups-datalist"
                  maxLength={60}
                  value={grupo}
                  onChange={(e) => setGrupo(e.target.value)}
                  placeholder="Ex.: Gastronomia, Dia de chuva, Imperdíveis..."
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-xs"
                />
                <datalist id="pin-groups-datalist">
                  {quickGroups.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </label>

              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {quickGroups.slice(0, 8).map((item) => {
                  const selected = grupo.trim() === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setGrupo(selected ? '' : item)}
                      aria-pressed={selected}
                      className={cn(
                        'rounded-full px-2.5 py-0.5 text-[11px] font-medium transition cursor-pointer',
                        selected
                          ? 'bg-[var(--primary)] text-white'
                          : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Cor do pin</SectionLabel>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPinColor('')}
                  aria-pressed={pinColor === ''}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                    pinColor === ''
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)]',
                  )}
                >
                  Padrão
                </button>
                {PIN_COLOR_PALETTE.map((swatch) => {
                  const selected = pinColor.toUpperCase() === swatch.hex.toUpperCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      onClick={() => setPinColor(selected ? '' : swatch.hex)}
                      title={swatch.name}
                      aria-label={`Cor ${swatch.name}`}
                      aria-pressed={selected}
                      style={{ backgroundColor: swatch.hex }}
                      className={cn(
                        'h-6 w-6 rounded-full border-2 transition cursor-pointer',
                        selected
                          ? 'border-white ring-2 ring-[var(--text-primary)] scale-110'
                          : 'border-white/80 opacity-85 hover:opacity-100',
                      )}
                    />
                  );
                })}
              </div>
            </div>

            <div>
              <SectionLabel className="mb-1.5">Ícone do pin</SectionLabel>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPinIcon('')}
                  aria-pressed={pinIcon === ''}
                  className={cn(
                    'rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                    pinIcon === ''
                      ? 'bg-[var(--primary)] text-white'
                      : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)]',
                  )}
                >
                  Padrão
                </button>
                {PIN_ICON_VALUES.map((key) => {
                  const info = PIN_ICON_MAP[key];
                  const IconComp = info.Icon;
                  const selected = pinIcon === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setPinIcon(selected ? '' : key)}
                      title={info.label}
                      aria-label={info.label}
                      aria-pressed={selected}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-lg border transition cursor-pointer',
                        selected
                          ? 'border-[var(--primary)] bg-[var(--primary)] text-white'
                          : 'border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Ingresso / custo */}
          <div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block sm:col-span-2">
                <SectionLabel className="mb-1">Ingresso / custo</SectionLabel>
                <input
                  type="text"
                  value={costStr}
                  onChange={(e) => setCostStr(e.target.value)}
                  placeholder="Ex.: 9,00"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                />
              </label>
              <label className="block">
                <SectionLabel className="mb-1">Moeda</SectionLabel>
                <select
                  value={costCurrency}
                  onChange={(e) => setCostCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
                >
                  {CURRENCY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Com uma viagem escolhida, entra como rascunho no Financeiro dela como gasto previsto.
            </p>
          </div>

          {/* Horário de funcionamento e dias fechados */}
          <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
            <label className="block">
              <SectionLabel className="mb-1">Horário de funcionamento</SectionLabel>
              <input
                type="text"
                value={horarioGeral}
                onChange={(e) => setHorarioGeral(e.target.value)}
                placeholder="Ex.: 10:00–18:00"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
              />
            </label>

            <div>
              <SectionLabel className="mb-1.5">Dias em que fecha</SectionLabel>
              <div className="flex flex-wrap gap-1.5">
                {DIA_SEMANA_ORDER.map((day) => {
                  const closed = diasFecha.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleClosedDay(day)}
                      className={cn(
                        'rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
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
                    'rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer',
                    fechaFeriados
                      ? 'bg-[var(--chip-alert-bg)] text-[var(--chip-alert-fg)]'
                      : 'border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-[var(--text-secondary)]',
                  )}
                >
                  Feriados
                </button>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Nenhum dia marcado: aberto todos os dias.
              </p>
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={sameHoursEveryDay}
                  onChange={(e) => setSameHoursEveryDay(e.target.checked)}
                  className="h-4 w-4 accent-[var(--primary)]"
                />
                Usar o mesmo horário todos os dias
              </label>

              {!sameHoursEveryDay && (
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {DIA_SEMANA_ORDER.map((day) => (
                    <label key={day} className="flex items-center gap-2 text-xs">
                      <span className="w-8 font-medium text-[var(--text-secondary)]">
                        {DIA_SEMANA_SHORT[day]}
                      </span>
                      <input
                        type="text"
                        value={horarioPorDia[day] ?? ''}
                        onChange={(e) =>
                          setHorarioPorDia((prev) => ({ ...prev, [day]: e.target.value }))
                        }
                        placeholder={
                          horarioGeral ? `${horarioGeral} (igual ao geral)` : 'igual ao geral'
                        }
                        className="flex-1 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-2.5 py-1 text-xs"
                      />
                    </label>
                  ))}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={boaParaChuva}
                onChange={(e) => setBoaParaChuva(e.target.checked)}
                className="h-4 w-4 accent-[var(--primary)]"
              />
              Boa opção para dias de chuva
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Observações</SectionLabel>
            <textarea
              rows={2}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Dicas, por que quero ir, como comprar o ingresso..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
            />
          </label>

          <label className="block">
            <SectionLabel className="mb-1">Links (um por linha)</SectionLabel>
            <textarea
              rows={2}
              value={linksText}
              onChange={(e) => setLinksText(e.target.value)}
              placeholder="https://teleferico.com.ec/horarios-y-tarifas/"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-xs"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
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
