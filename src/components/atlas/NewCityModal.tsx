import { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { COUNTRY_STATUS_META, COUNTRY_STATUS_ORDER, createCity } from '@/db/atlasActions';
import { Button } from '@/components/ui/Button';
import { SectionLabel } from '@/components/ui/SectionLabel';
import type { CountryStatus, Subdivision } from '@/types/models';

interface NewCityModalProps {
  open: boolean;
  countryIso2: string;
  countryName: string;
  subdivisions: Subdivision[];
  defaultSubdivisionId?: string;
  onClose: () => void;
}

interface PhotonSearchResult {
  label: string;
  nome: string;
  lat: number;
  lon: number;
}

const CITY_TYPES = ['Cidade', 'Região', 'Ilha', 'Vilarejo', 'Parque'];

export function NewCityModal({
  open,
  countryIso2,
  countryName,
  subdivisions,
  defaultSubdivisionId,
  onClose,
}: NewCityModalProps) {
  const [nome, setNome] = useState('');
  const [tipo, setTipo] = useState('Cidade');
  const [status, setStatus] = useState<CountryStatus>('visitado');
  const [subdivisionId, setSubdivisionId] = useState(defaultSubdivisionId ?? '');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [descricao, setDescricao] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [searchingCoords, setSearchingCoords] = useState(false);
  const [searchResults, setSearchResults] = useState<PhotonSearchResult[]>([]);

  useEffect(() => {
    if (!open) return;
    setNome('');
    setTipo('Cidade');
    setStatus('visitado');
    setSubdivisionId(defaultSubdivisionId ?? '');
    setLatStr('');
    setLonStr('');
    setDescricao('');
    setSearchResults([]);
  }, [open, defaultSubdivisionId, countryIso2]);

  if (!open) return null;

  const handleSearchCoordinates = async () => {
    const selectedSub = subdivisions.find((s) => s.id === subdivisionId);
    const contextParts = [nome.trim(), selectedSub?.nome, countryName].filter(Boolean);
    const query = contextParts.join(', ');
    if (!nome.trim() && !selectedSub) {
      toast.info('Digite o nome da cidade para buscar as coordenadas.');
      return;
    }

    setSearchingCoords(true);
    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5`;
      const response = await fetch(url);
      if (!response.ok) throw new Error('Falha na consulta ao Photon/OSM.');
      const data = (await response.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: { name?: string; state?: string; country?: string };
        }>;
      };

      const parsed: PhotonSearchResult[] = (data.features ?? [])
        .map((feat) => {
          const coords = feat.geometry?.coordinates;
          if (!coords || coords.length < 2) return null;
          const placeName = feat.properties?.name || nome.trim() || selectedSub?.nome || '';
          if (!placeName) return null;
          const parts = [placeName, feat.properties?.state, feat.properties?.country].filter(
            Boolean,
          );
          return {
            label: parts.join(', '),
            nome: placeName,
            lon: Number(coords[0].toFixed(5)),
            lat: Number(coords[1].toFixed(5)),
          };
        })
        .filter((item): item is PhotonSearchResult => item !== null);

      if (parsed.length === 0) {
        toast.info('Nenhum local encontrado para essa busca.');
        setSearchResults([]);
      } else {
        setSearchResults(parsed);
      }
    } catch {
      toast.info('Busca online indisponível (offline ou erro de rede). Você pode preencher as coordenadas manualmente.');
    } finally {
      setSearchingCoords(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim()) {
      toast.error('Informe o nome da cidade ou região.');
      return;
    }

    const parsedLat = latStr.trim() ? Number(latStr.trim().replace(',', '.')) : undefined;
    const parsedLon = lonStr.trim() ? Number(lonStr.trim().replace(',', '.')) : undefined;

    if (
      (parsedLat !== undefined && (Number.isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLon !== undefined && (Number.isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180))
    ) {
      toast.error('Coordenadas inválidas. Verifique latitude (−90 a 90) e longitude (−180 a 180).');
      return;
    }

    setSubmitting(true);
    try {
      await createCity({
        countryIso2,
        subdivisionId: subdivisionId || undefined,
        nome: nome.trim(),
        tipo,
        status,
        lat: parsedLat,
        lon: parsedLon,
        descricao: descricao.trim() || undefined,
      });
      toast.success(`${nome.trim()} adicionada a ${countryName}.`);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar a cidade.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-new-city-title"
    >
      <div className="atlas-card max-h-[92vh] w-full max-w-md overflow-y-auto bg-[var(--bg-card-solid)] p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2
            id="modal-new-city-title"
            className="font-serif text-xl font-semibold text-[var(--text-primary)]"
          >
            Nova cidade em {countryName}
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <SectionLabel className="mb-1">Nome *</SectionLabel>
            <div className="flex gap-2">
              <input
                type="text"
                required
                autoFocus
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Fortaleza"
                className="flex-1 rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleSearchCoordinates}
                disabled={searchingCoords}
                title="Buscar cidade e coordenadas via OpenStreetMap / Photon"
              >
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
                {searchingCoords ? 'Buscando…' : 'Buscar'}
              </Button>
            </div>

            {searchResults.length > 0 && (
              <ul className="mt-1.5 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] text-xs">
                {searchResults.map((res, idx) => (
                  <li key={`${res.label}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setNome(res.nome);
                        setLatStr(String(res.lat));
                        setLonStr(String(res.lon));
                        setSearchResults([]);
                      }}
                      className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--bg-subtle)] cursor-pointer"
                    >
                      <span className="font-medium text-[var(--text-primary)]">{res.label}</span>
                      <span className="shrink-0 text-[10px] text-[var(--text-muted)]">
                        {res.lat}, {res.lon}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <SectionLabel className="mb-1">Tipo</SectionLabel>
              <select
                value={tipo}
                onChange={(e) => setTipo(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {CITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <SectionLabel className="mb-1">Meu status</SectionLabel>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CountryStatus)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                {COUNTRY_STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {COUNTRY_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {subdivisions.length > 0 && (
            <label className="block">
              <SectionLabel className="mb-1">Estado / nação (opcional)</SectionLabel>
              <select
                value={subdivisionId}
                onChange={(e) => setSubdivisionId(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
              >
                <option value="">Sem subdivisão específica</option>
                {subdivisions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <SectionLabel className="mb-1">Latitude</SectionLabel>
                <input
                  type="text"
                  value={latStr}
                  onChange={(e) => setLatStr(e.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
              <label className="block">
                <SectionLabel className="mb-1">Longitude</SectionLabel>
                <input
                  type="text"
                  value={lonStr}
                  onChange={(e) => setLonStr(e.target.value)}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
              Opcional. Com coordenadas, a cidade aparece no mapa.
            </p>
          </div>

          <label className="block">
            <SectionLabel className="mb-1">Descrição</SectionLabel>
            <textarea
              rows={3}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Notas sobre o lugar, época ou experiências..."
              className="w-full rounded-xl border border-[var(--border-card)] bg-[var(--bg-card)] px-3 py-2 text-sm text-[var(--text-primary)]"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              Salvar
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
