import Fuse from 'fuse.js';
import type {
  City,
  Country,
  Memory,
  Place,
  Task,
  TravelDoc,
  Trip,
  Wish,
} from '@/types/models';
import { formatPeriodWithoutDuration, formatShortDate } from '@/utils/format';

export interface GlobalSearchItem {
  id: string;
  title: string;
  subtitle: string;
  to: string;
  badge?: string;
}

export interface GlobalSearchGroup {
  key: string;
  label: string;
  items: GlobalSearchItem[];
}

export function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

interface SearchDoc {
  item: GlobalSearchItem;
  primary: string;
  secondary: string;
}

function searchBucket(entries: SearchDoc[], tokens: string[], limit = 5): GlobalSearchItem[] {
  if (entries.length === 0 || tokens.length === 0) return [];

  const fuse = new Fuse(entries, {
    keys: [
      { name: 'primary', weight: 2 },
      { name: 'secondary', weight: 1 },
    ],
    threshold: 0.35,
    ignoreLocation: true,
    minMatchCharLength: 1,
    includeScore: true,
  });

  if (tokens.length === 1) {
    const token = tokens[0]!;
    return fuse
      .search(token)
      .slice(0, limit)
      .map((r) => r.item.item);
  }

  // Busca multi-termo: exige que cada token case (por fuzzy ou substring) em primary/secondary
  const scoreById = new Map<string, { item: GlobalSearchItem; score: number; hits: number }>();

  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!;
    const hits = fuse.search(token);
    for (const hit of hits) {
      const id = hit.item.item.id;
      const existing = scoreById.get(id);
      if (i === 0) {
        scoreById.set(id, {
          item: hit.item.item,
          score: hit.score ?? 0,
          hits: 1,
        });
      } else if (existing && existing.hits === i) {
        existing.score += hit.score ?? 0;
        existing.hits += 1;
      }
    }
  }

  return Array.from(scoreById.values())
    .filter((entry) => entry.hits === tokens.length)
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map((entry) => entry.item);
}

function joinNormalized(...parts: Array<string | undefined>): string {
  return parts
    .filter((p): p is string => Boolean(p && p.trim()))
    .map(normalizeSearchText)
    .join(' ');
}

export function searchAtlasRecords(
  query: string,
  records: {
    trips: Trip[];
    countries: Country[];
    cities: City[];
    places: Place[];
    docs: TravelDoc[];
    tasks: Task[];
    memories: Memory[];
    wishes: Wish[];
  },
): GlobalSearchGroup[] {
  const norm = normalizeSearchText(query);
  if (!norm) return [];
  const tokens = norm.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const tripById = new Map<string, Trip>();
  for (const t of records.trips) tripById.set(t.id, t);

  const cityById = new Map<string, City>();
  for (const c of records.cities) cityById.set(c.id, c);

  const countryByIso2 = new Map<string, Country>();
  for (const c of records.countries) countryByIso2.set(c.iso2, c);

  const buckets: Array<{ key: string; label: string; docs: SearchDoc[] }> = [
    {
      key: 'trips',
      label: 'Viagens',
      docs: records.trips.map((t) => ({
        item: {
          id: `trip-${t.id}`,
          title: t.nome,
          subtitle: formatPeriodWithoutDuration(t.inicio, t.fim, t.dataEmAberto),
          to: `/viagens/${t.id}/resumo`,
          badge: 'Viagem',
        },
        primary: normalizeSearchText(t.nome),
        secondary: joinNormalized(t.objetivos, t.notas, ...(t.interesses ?? [])),
      })),
    },
    {
      key: 'countries',
      label: 'Países',
      docs: records.countries.map((c) => ({
        item: {
          id: `country-${c.iso2}`,
          title: c.nome,
          subtitle: `${c.continente} · ${c.iso2}`,
          to: `/atlas?pais=${c.iso2}`,
          badge: 'País',
        },
        primary: normalizeSearchText(c.nome),
        secondary: joinNormalized(c.iso2, c.regiao, c.continente, c.visaBR?.observacoes),
      })),
    },
    {
      key: 'places',
      label: 'Lugares / Pins',
      docs: records.places
        .filter((p) => !p.isCasa)
        .map((p) => {
          const cityName = p.cityId ? cityById.get(p.cityId)?.nome : undefined;
          const countryName = countryByIso2.get(p.countryIso2)?.nome;
          return {
            item: {
              id: `place-${p.id}`,
              title: p.nome,
              subtitle:
                [cityName, countryName, p.grupo].filter(Boolean).join(' · ') || 'Lugar no mapa',
              to: `/explorar?placeId=${p.id}`,
              badge: 'Lugar',
            },
            primary: normalizeSearchText(p.nome),
            secondary: joinNormalized(p.grupo, p.observacoes, cityName, countryName),
          };
        }),
    },
    {
      key: 'cities',
      label: 'Cidades',
      docs: records.cities.map((c) => {
        const countryName = countryByIso2.get(c.countryIso2)?.nome;
        return {
          item: {
            id: `city-${c.id}`,
            title: c.nome,
            subtitle: `${c.tipo} · ${countryName ?? c.countryIso2}`,
            to: `/atlas?pais=${c.countryIso2}`,
            badge: 'Cidade',
          },
          primary: normalizeSearchText(c.nome),
          secondary: joinNormalized(c.tipo, countryName, c.countryIso2),
        };
      }),
    },
    {
      key: 'docs',
      label: 'Documentos e vistos',
      docs: records.docs.map((d) => ({
        item: {
          id: `doc-${d.id}`,
          title: d.descricao,
          subtitle: d.tripId
            ? tripById.get(d.tripId)?.nome ?? 'Documento da viagem'
            : 'Documento pessoal',
          to: d.tripId ? `/viagens/${d.tripId}/documentos` : '/documentos',
          badge: 'Documento',
        },
        primary: normalizeSearchText(d.descricao),
        secondary: joinNormalized(d.tipo, d.ondeGuardado, d.paisEmissor),
      })),
    },
    {
      key: 'tasks',
      label: 'Checklist e tarefas',
      docs: records.tasks.map((t) => {
        const tripName = t.tripId ? tripById.get(t.tripId)?.nome : undefined;
        return {
          item: {
            id: `task-${t.id}`,
            title: t.titulo,
            subtitle: t.tripId ? tripName ?? 'Tarefa' : 'Tarefa geral',
            to: t.tripId ? `/viagens/${t.tripId}/checklist` : '/checklist',
            badge: t.feita ? 'Feita' : 'Pendente',
          },
          primary: normalizeSearchText(t.titulo),
          secondary: joinNormalized(tripName),
        };
      }),
    },
    {
      key: 'memories',
      label: 'Diário de viagem',
      docs: records.memories.map((m) => {
        const tripName = m.tripId ? tripById.get(m.tripId)?.nome : undefined;
        const subtitle = [formatShortDate(m.data), tripName].filter(Boolean).join(' · ');
        return {
          item: {
            id: `mem-${m.id}`,
            title: m.titulo,
            subtitle: subtitle || 'Diário de viagem',
            to: m.tripId ? `/viagens/${m.tripId}/diario` : '/diario',
            badge: 'Memória',
          },
          primary: normalizeSearchText(m.titulo),
          secondary: joinNormalized(m.texto, m.categoria, ...(m.tags ?? []), tripName),
        };
      }),
    },
    {
      key: 'wishes',
      label: 'Lista de desejos',
      docs: records.wishes.map((w) => {
        const countryName = w.countryIso2 ? countryByIso2.get(w.countryIso2)?.nome : undefined;
        return {
          item: {
            id: `wish-${w.id}`,
            title: w.titulo,
            subtitle: w.epoca || 'Lista de desejos',
            to: '/desejos',
            badge: 'Desejo',
          },
          primary: normalizeSearchText(w.titulo),
          secondary: joinNormalized(w.motivo, w.epoca, countryName),
        };
      }),
    },
  ];

  const groups: GlobalSearchGroup[] = [];
  for (const bucket of buckets) {
    const items = searchBucket(bucket.docs, tokens, 5);
    if (items.length > 0) {
      groups.push({ key: bucket.key, label: bucket.label, items });
    }
  }
  return groups;
}
