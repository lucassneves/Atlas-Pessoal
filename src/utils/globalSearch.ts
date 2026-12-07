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

function includesNormalized(normQuery: string, ...fields: Array<string | undefined>): boolean {
  if (!normQuery) return false;
  for (const field of fields) {
    if (field && normalizeSearchText(field).includes(normQuery)) {
      return true;
    }
  }
  return false;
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

  const tripById = new Map<string, Trip>();
  for (const t of records.trips) tripById.set(t.id, t);

  const cityById = new Map<string, City>();
  for (const c of records.cities) cityById.set(c.id, c);

  const countryByIso2 = new Map<string, Country>();
  for (const c of records.countries) countryByIso2.set(c.iso2, c);

  const groups: GlobalSearchGroup[] = [];

  const tripMatches = records.trips
    .filter((t) => includesNormalized(norm, t.nome, t.objetivos, t.notas, ...t.interesses))
    .slice(0, 5)
    .map<GlobalSearchItem>((t) => ({
      id: `trip-${t.id}`,
      title: t.nome,
      subtitle: t.dataEmAberto || (t.inicio ? `${t.inicio}${t.fim ? ` → ${t.fim}` : ''}` : 'Sem data'),
      to: `/viagens/${t.id}/resumo`,
      badge: 'Viagem',
    }));
  if (tripMatches.length > 0) {
    groups.push({ key: 'trips', label: 'Viagens', items: tripMatches });
  }

  const countryMatches = records.countries
    .filter((c) =>
      includesNormalized(norm, c.nome, c.iso2, c.regiao, c.continente, c.visaBR?.observacoes),
    )
    .slice(0, 5)
    .map<GlobalSearchItem>((c) => ({
      id: `country-${c.iso2}`,
      title: c.nome,
      subtitle: `${c.continente} · ${c.iso2}`,
      to: `/atlas?pais=${c.iso2}`,
      badge: 'País',
    }));
  if (countryMatches.length > 0) {
    groups.push({ key: 'countries', label: 'Países', items: countryMatches });
  }

  const placeMatches = records.places
    .filter((p) => {
      if (p.isCasa) return false;
      const cityName = p.cityId ? cityById.get(p.cityId)?.nome : undefined;
      const countryName = countryByIso2.get(p.countryIso2)?.nome;
      return includesNormalized(norm, p.nome, p.grupo, p.observacoes, cityName, countryName);
    })
    .slice(0, 5)
    .map<GlobalSearchItem>((p) => {
      const cityName = p.cityId ? cityById.get(p.cityId)?.nome : undefined;
      const countryName = countryByIso2.get(p.countryIso2)?.nome;
      return {
        id: `place-${p.id}`,
        title: p.nome,
        subtitle: [cityName, countryName, p.grupo].filter(Boolean).join(' · ') || 'Lugar no mapa',
        to: `/explorar?placeId=${p.id}`,
        badge: 'Lugar',
      };
    });
  if (placeMatches.length > 0) {
    groups.push({ key: 'places', label: 'Lugares / Pins', items: placeMatches });
  }

  const cityMatches = records.cities
    .filter((c) => includesNormalized(norm, c.nome, c.tipo, countryByIso2.get(c.countryIso2)?.nome))
    .slice(0, 5)
    .map<GlobalSearchItem>((c) => ({
      id: `city-${c.id}`,
      title: c.nome,
      subtitle: `${c.tipo} · ${countryByIso2.get(c.countryIso2)?.nome ?? c.countryIso2}`,
      to: `/atlas?pais=${c.countryIso2}`,
      badge: 'Cidade',
    }));
  if (cityMatches.length > 0) {
    groups.push({ key: 'cities', label: 'Cidades', items: cityMatches });
  }

  const docMatches = records.docs
    .filter((d) =>
      includesNormalized(norm, d.descricao, d.tipo, d.ondeGuardado, d.paisEmissor),
    )
    .slice(0, 5)
    .map<GlobalSearchItem>((d) => ({
      id: `doc-${d.id}`,
      title: d.descricao,
      subtitle: d.tripId
        ? tripById.get(d.tripId)?.nome ?? 'Documento da viagem'
        : 'Documento pessoal',
      to: d.tripId ? `/viagens/${d.tripId}/documentos` : '/documentos',
      badge: 'Documento',
    }));
  if (docMatches.length > 0) {
    groups.push({ key: 'docs', label: 'Documentos e vistos', items: docMatches });
  }

  const taskMatches = records.tasks
    .filter((t) => includesNormalized(norm, t.titulo, t.tripId ? tripById.get(t.tripId)?.nome : ''))
    .slice(0, 5)
    .map<GlobalSearchItem>((t) => ({
      id: `task-${t.id}`,
      title: t.titulo,
      subtitle: t.tripId ? tripById.get(t.tripId)?.nome ?? 'Tarefa' : 'Tarefa geral',
      to: t.tripId ? `/viagens/${t.tripId}/checklist` : '/checklist',
      badge: t.feita ? 'Feita' : 'Pendente',
    }));
  if (taskMatches.length > 0) {
    groups.push({ key: 'tasks', label: 'Checklist e tarefas', items: taskMatches });
  }

  const memoryMatches = records.memories
    .filter((m) => includesNormalized(norm, m.titulo, m.texto, m.categoria, ...m.tags))
    .slice(0, 5)
    .map<GlobalSearchItem>((m) => ({
      id: `mem-${m.id}`,
      title: m.titulo,
      subtitle: `${m.data}${m.tripId ? ` · ${tripById.get(m.tripId)?.nome ?? ''}` : ''}`,
      to: m.tripId ? `/viagens/${m.tripId}/diario` : '/diario',
      badge: 'Memória',
    }));
  if (memoryMatches.length > 0) {
    groups.push({ key: 'memories', label: 'Diário de viagem', items: memoryMatches });
  }

  const wishMatches = records.wishes
    .filter((w) =>
      includesNormalized(
        norm,
        w.titulo,
        w.motivo,
        w.epoca,
        w.countryIso2 ? countryByIso2.get(w.countryIso2)?.nome : undefined,
      ),
    )
    .slice(0, 5)
    .map<GlobalSearchItem>((w) => ({
      id: `wish-${w.id}`,
      title: w.titulo,
      subtitle: w.epoca || 'Lista de desejos',
      to: '/desejos',
      badge: 'Desejo',
    }));
  if (wishMatches.length > 0) {
    groups.push({ key: 'wishes', label: 'Lista de desejos', items: wishMatches });
  }

  return groups;
}
