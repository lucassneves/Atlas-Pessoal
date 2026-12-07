import { useEffect, useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { toast } from 'sonner';
import {
  addTripDestination,
  calculateNights,
  updateTripDestination,
} from '@/db/tripActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { City, Country, TripDestination } from '@/types/models';
import { cn } from '@/utils/cn';

interface DestinationModalProps {
  open: boolean;
  tripId: string;
  destination?: TripDestination | null;
  cities: City[];
  countries: Country[];
  onClose: () => void;
}

interface PhotonPlaceOption {
  label: string;
  nome: string;
  lat: number;
  lon: number;
}

export function DestinationModal({
  open,
  tripId,
  destination,
  cities,
  countries,
  onClose,
}: DestinationModalProps) {
  const isEditing = Boolean(destination);

  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [cityId, setCityId] = useState('');
  const [countryIso2, setCountryIso2] = useState('BR');
  const [newCityName, setNewCityName] = useState('');
  const [newCityLat, setNewCityLat] = useState('');
  const [newCityLon, setNewCityLon] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PhotonPlaceOption[]>([]);

  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [noitesStr, setNoitesStr] = useState('');
  const [nota, setNota] = useState('');
  const [saving, setSaving] = useState(false);

  const countryNameByIso2 = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of countries) map.set(c.iso2, c.nome);
    return map;
  }, [countries]);

  const sortedCities = useMemo(
    () => [...cities].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    [cities],
  );

  useEffect(() => {
    if (!open) return;
    setSearchResults([]);
    if (destination) {
      setMode('existing');
      setCityId(destination.cityId);
      setInicio(destination.inicio ?? '');
      setFim(destination.fim ?? '');
      setNoitesStr(destination.noites !== undefined ? String(destination.noites) : '');
      setNota(destination.nota ?? '');
    } else {
      setMode(sortedCities.length > 0 ? 'existing' : 'new');
      setCityId(sortedCities[0]?.id ?? '');
      setCountryIso2('BR');
      setNewCityName('');
      setNewCityLat('');
      setNewCityLon('');
      setInicio('');
      setFim('');
      setNoitesStr('');
      setNota('');
    }
  }, [open, destination, sortedCities]);

  if (!open) return null;

  const handleDateChange = (nextInicio: string, nextFim: string) => {
    setInicio(nextInicio);
    setFim(nextFim);
    const calculated = calculateNights(nextInicio, nextFim);
    if (calculated !== undefined) {
      setNoitesStr(String(calculated));
    }
  };

  const handleSearchCity = async () => {
    if (!newCityName.trim()) {
      toast.info('Digite o nome da cidade para buscar.');
      return;
    }
    const countryName = countryNameByIso2.get(countryIso2) ?? '';
    const query = countryName ? `${newCityName.trim()}, ${countryName}` : newCityName.trim();

    setSearching(true);
    try {
      const resp = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`);
      if (!resp.ok) throw new Error('Falha na busca');
      const data = (await resp.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: { name?: string; state?: string; country?: string };
        }>;
      };

      const parsed: PhotonPlaceOption[] = (data.features ?? [])
        .map((feat) => {
          const coords = feat.geometry?.coordinates;
          if (!coords || coords.length < 2) return null;
          const nome = feat.properties?.name || newCityName.trim();
          const label = [nome, feat.properties?.state, feat.properties?.country]
            .filter(Boolean)
            .join(', ');
          return {
            label,
            nome,
            lon: Number(coords[0].toFixed(5)),
            lat: Number(coords[1].toFixed(5)),
          };
        })
        .filter((x): x is PhotonPlaceOption => x !== null);

      if (parsed.length === 0) {
        toast.info('Nenhum local encontrado para essa busca.');
      }
      setSearchResults(parsed);
    } catch {
      toast.info('Busca online indisponível. Você pode salvar apenas com o nome da cidade.');
    } finally {
      setSearching(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inicio && fim && fim < inicio) {
      toast.error('A data final do destino não pode ser anterior ao início.');
      return;
    }

    const parsedNights = noitesStr.trim() !== '' ? Number(noitesStr.trim()) : undefined;
    if (parsedNights !== undefined && (Number.isNaN(parsedNights) || parsedNights < 0)) {
      toast.error('Quantidade de noites inválida.');
      return;
    }

    setSaving(true);
    try {
      if (isEditing && destination) {
        await updateTripDestination(destination.id, {
          cityId,
          inicio: inicio || undefined,
          fim: fim || undefined,
          noites: parsedNights,
          nota,
        });
        toast.success('Destino atualizado.');
      } else if (mode === 'existing') {
        if (!cityId) {
          toast.error('Selecione uma cidade.');
          setSaving(false);
          return;
        }
        await addTripDestination({
          tripId,
          cityId,
          inicio: inicio || undefined,
          fim: fim || undefined,
          noites: parsedNights,
          nota,
        });
        toast.success('Destino adicionado à viagem.');
      } else {
        if (!newCityName.trim()) {
          toast.error('Informe o nome da cidade.');
          setSaving(false);
          return;
        }
        const lat = newCityLat.trim() ? Number(newCityLat.trim().replace(',', '.')) : undefined;
        const lon = newCityLon.trim() ? Number(newCityLon.trim().replace(',', '.')) : undefined;
        await addTripDestination({
          tripId,
          newCity: {
            countryIso2,
            nome: newCityName.trim(),
            lat: lat !== undefined && !Number.isNaN(lat) ? lat : undefined,
            lon: lon !== undefined && !Number.isNaN(lon) ? lon : undefined,
          },
          inicio: inicio || undefined,
          fim: fim || undefined,
          noites: parsedNights,
          nota,
        });
        toast.success('Destino adicionado à viagem.');
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao salvar destino.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-destination-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-lg overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="modal-destination-title"
            className="font-serif text-xl font-semibold text-[var(--text-primary)]"
          >
            {isEditing ? 'Editar destino' : 'Adicionar destino'}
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isEditing && (
            <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => setMode('existing')}
                className={cn(
                  'rounded-lg py-1.5 text-xs font-medium transition cursor-pointer',
                  mode === 'existing'
                    ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]',
                )}
              >
                Cidade cadastrada
              </button>
              <button
                type="button"
                onClick={() => setMode('new')}
                className={cn(
                  'rounded-lg py-1.5 text-xs font-medium transition cursor-pointer',
                  mode === 'new'
                    ? 'bg-[var(--bg-card-solid)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-muted)]',
                )}
              >
                Nova cidade
              </button>
            </div>
          )}

          {mode === 'existing' ? (
            <label className="block">
              <SectionLabel className="mb-1">Cidade *</SectionLabel>
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {sortedCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} — {countryNameByIso2.get(c.countryIso2) ?? c.countryIso2}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3.5">
              <label className="block">
                <SectionLabel className="mb-1">País *</SectionLabel>
                <select
                  value={countryIso2}
                  onChange={(e) => setCountryIso2(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                >
                  {countries.map((c) => (
                    <option key={c.iso2} value={c.iso2}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <SectionLabel className="mb-1">Nome da cidade *</SectionLabel>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newCityName}
                    onChange={(e) => setNewCityName(e.target.value)}
                    placeholder="Ex.: Baños"
                    className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-2 text-sm"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleSearchCity}
                    disabled={searching}
                  >
                    <Search className="h-3.5 w-3.5" aria-hidden="true" />
                    {searching ? 'Buscando…' : 'Buscar'}
                  </Button>
                </div>

                {searchResults.length > 0 && (
                  <ul className="mt-1.5 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] text-xs">
                    {searchResults.map((res, idx) => (
                      <li key={`${res.label}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => {
                            setNewCityName(res.nome);
                            setNewCityLat(String(res.lat));
                            setNewCityLon(String(res.lon));
                            setSearchResults([]);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-[var(--bg-subtle)] cursor-pointer"
                        >
                          <span className="font-medium">{res.label}</span>
                          <span className="text-[10px] text-[var(--text-muted)]">
                            {res.lat}, {res.lon}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <SectionLabel className="mb-1">Latitude (opcional)</SectionLabel>
                  <input
                    type="text"
                    value={newCityLat}
                    onChange={(e) => setNewCityLat(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                  />
                </label>
                <label className="block">
                  <SectionLabel className="mb-1">Longitude (opcional)</SectionLabel>
                  <input
                    type="text"
                    value={newCityLon}
                    onChange={(e) => setNewCityLon(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card-solid)] px-3 py-1.5 text-sm"
                  />
                </label>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                Se a cidade já existir neste país, será reutilizada sem duplicação.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <SectionLabel className="mb-1">Chegada</SectionLabel>
              <input
                type="date"
                value={inicio}
                onChange={(e) => handleDateChange(e.target.value, fim)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Saída</SectionLabel>
              <input
                type="date"
                value={fim}
                onChange={(e) => handleDateChange(inicio, e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <SectionLabel className="mb-1">Noites</SectionLabel>
              <input
                type="number"
                min={0}
                value={noitesStr}
                onChange={(e) => setNoitesStr(e.target.value)}
                placeholder="Auto"
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-1.5 text-sm"
              />
            </label>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Nota sobre este destino</SectionLabel>
            <textarea
              rows={2}
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              placeholder="Ex.: Muito legal!! Pessoas muito gentis"
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm"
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
