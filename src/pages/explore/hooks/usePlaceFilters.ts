import { useCallback, useMemo, useState } from 'react';
import { PLACE_CATEGORY_VALUES } from '@/config/pinCatalog';
import { PLACE_CATEGORY_LABELS } from '@/db/placeActivityActions';
import type { City, Country, Place, PlaceCategory, PlaceStatus } from '@/types/models';

export type PlaceGroupBy = 'flat' | 'categoria' | 'grupo' | 'cidade';

export function usePlaceFilters(
  places: Place[],
  cityById: Map<string, City>,
  countryByIso2: Map<string, Country>,
) {
  const [tripFilter, setTripFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<PlaceStatus | ''>('');
  const [categoryFilter, setCategoryFilter] = useState<PlaceCategory | ''>('');
  const [groupFilter, setGroupFilter] = useState('');
  const [groupBy, setGroupBy] = useState<PlaceGroupBy>('flat');

  const myPlaces = useMemo(() => places.filter((p) => !p.isCasa), [places]);

  const availableGroups = useMemo(() => {
    const unique = new Set<string>();
    for (const p of myPlaces) {
      const clean = p.grupo?.trim();
      if (clean) unique.add(clean);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [myPlaces]);

  const categoryCounts = useMemo(() => {
    const counts = new Map<PlaceCategory, number>();
    for (const p of myPlaces) {
      counts.set(p.categoria, (counts.get(p.categoria) ?? 0) + 1);
    }
    return PLACE_CATEGORY_VALUES.filter((cat) => (counts.get(cat) ?? 0) > 0).map((cat) => ({
      category: cat,
      label: PLACE_CATEGORY_LABELS[cat],
      count: counts.get(cat) ?? 0,
    }));
  }, [myPlaces]);

  const hasActiveFilters = Boolean(tripFilter || statusFilter || categoryFilter || groupFilter);

  const clearFilters = useCallback(() => {
    setTripFilter('');
    setStatusFilter('');
    setCategoryFilter('');
    setGroupFilter('');
  }, []);

  const filteredPlaces = useMemo(() => {
    return myPlaces
      .filter((p) => {
        if (tripFilter && p.tripId !== tripFilter) return false;
        if (statusFilter && p.situacao !== statusFilter) return false;
        if (categoryFilter && p.categoria !== categoryFilter) return false;
        if (groupFilter === '__sem_grupo__' && p.grupo?.trim()) return false;
        if (
          groupFilter &&
          groupFilter !== '__sem_grupo__' &&
          (p.grupo ?? '').trim() !== groupFilter
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [myPlaces, tripFilter, statusFilter, categoryFilter, groupFilter]);

  const groupedPlaceSections = useMemo(() => {
    if (groupBy === 'flat') {
      return [
        {
          key: 'all',
          title: '',
          category: undefined as PlaceCategory | undefined,
          items: filteredPlaces,
        },
      ];
    }

    const sections = new Map<
      string,
      { key: string; title: string; category?: PlaceCategory; items: Place[] }
    >();

    for (const place of filteredPlaces) {
      let key: string;
      let title: string;
      let category: PlaceCategory | undefined;

      if (groupBy === 'categoria') {
        key = place.categoria;
        title = PLACE_CATEGORY_LABELS[place.categoria];
        category = place.categoria;
      } else if (groupBy === 'grupo') {
        const cleanGroup = place.grupo?.trim();
        key = cleanGroup ? `grp-${cleanGroup}` : '__sem_grupo__';
        title = cleanGroup || 'Sem coleção definida';
      } else {
        const city = place.cityId ? cityById.get(place.cityId) : undefined;
        const country = countryByIso2.get(place.countryIso2);
        key = place.cityId ? `city-${place.cityId}` : `country-${place.countryIso2}`;
        title = city
          ? `${city.nome}${country ? `, ${country.nome}` : ''}`
          : country?.nome ?? 'Sem cidade definida';
      }

      const current = sections.get(key) ?? { key, title, category, items: [] };
      current.items.push(place);
      sections.set(key, current);
    }

    return Array.from(sections.values()).sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
  }, [filteredPlaces, groupBy, cityById, countryByIso2]);

  return {
    tripFilter,
    setTripFilter,
    statusFilter,
    setStatusFilter,
    categoryFilter,
    setCategoryFilter,
    groupFilter,
    setGroupFilter,
    groupBy,
    setGroupBy,
    availableGroups,
    categoryCounts,
    hasActiveFilters,
    filteredPlaces,
    groupedPlaceSections,
    clearFilters,
  };
}
