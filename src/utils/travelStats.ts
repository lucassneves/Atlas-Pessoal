import distance from '@turf/distance';
import { point } from '@turf/helpers';
import { DateTime } from 'luxon';
import type {
  City,
  Country,
  Place,
  Subdivision,
  Trip,
  TripDestination,
} from '@/types/models';

export interface TravelAchievement {
  id: string;
  title: string;
  description: string;
  achieved: boolean;
  current: number;
  target: number;
}

export interface TimelineTripEntry {
  trip: Trip;
  year: string;
  days: number | null;
  destinationNames: string[];
  countryNames: string[];
}

export interface YearStatsEntry {
  year: string;
  tripCount: number;
  countries: string[];
}

export interface ComputedTravelStats {
  totalKmApprox: number;
  totalDaysTraveled: number;
  mostVisitedContinent: { name: string; count: number } | null;
  countriesPerYear: YearStatsEntry[];
  timeline: TimelineTripEntry[];
  achievements: TravelAchievement[];
}

const COMPLETED_OR_ACTIVE = new Set(['concluida', 'andamento']);

function calculateInclusiveDays(inicio?: string, fim?: string): number | null {
  if (!inicio || !fim) return null;
  const start = DateTime.fromISO(inicio).startOf('day');
  const end = DateTime.fromISO(fim).startOf('day');
  if (!start.isValid || !end.isValid || end < start) return null;
  return Math.max(1, Math.round(end.diff(start, 'days').days) + 1);
}

export function computeTravelStats({
  countries,
  subdivisions,
  cities,
  trips,
  destinations,
  places,
  homeCoords,
}: {
  countries: Country[];
  subdivisions: Subdivision[];
  cities: City[];
  trips: Trip[];
  destinations: TripDestination[];
  places: Place[];
  homeCoords: { lat: number; lon: number };
}): ComputedTravelStats {
  const countryByIso2 = new Map<string, Country>();
  for (const c of countries) countryByIso2.set(c.iso2, c);

  const cityById = new Map<string, City>();
  for (const c of cities) cityById.set(c.id, c);

  const destsByTrip = new Map<string, TripDestination[]>();
  for (const dest of destinations) {
    const list = destsByTrip.get(dest.tripId) ?? [];
    list.push(dest);
    destsByTrip.set(dest.tripId, list);
  }
  for (const list of destsByTrip.values()) {
    list.sort((a, b) => a.ordem - b.ordem);
  }

  let totalKm = 0;
  let totalDaysTraveled = 0;

  for (const trip of trips) {
    if (!COMPLETED_OR_ACTIVE.has(trip.status)) continue;

    const days = calculateInclusiveDays(trip.inicio, trip.fim);
    if (days !== null) {
      totalDaysTraveled += days;
    }

    const tripDests = (destsByTrip.get(trip.id) ?? [])
      .map((d) => cityById.get(d.cityId))
      .filter(
        (c): c is City =>
          Boolean(c) && typeof c!.lat === 'number' && typeof c!.lon === 'number',
      );

    if (tripDests.length > 0) {
      let prevPt = point([homeCoords.lon, homeCoords.lat]);
      for (const city of tripDests) {
        const nextPt = point([city.lon!, city.lat!]);
        totalKm += distance(prevPt, nextPt, { units: 'kilometers' });
        prevPt = nextPt;
      }
      totalKm += distance(prevPt, point([homeCoords.lon, homeCoords.lat]), {
        units: 'kilometers',
      });
    }
  }

  const visitedCountries = countries.filter(
    (c) => !c.isTerritorio && (c.status === 'visitado' || c.status === 'explorado'),
  );

  const continentCounts = new Map<string, number>();
  for (const c of visitedCountries) {
    continentCounts.set(c.continente, (continentCounts.get(c.continente) ?? 0) + 1);
  }
  let mostVisitedContinent: { name: string; count: number } | null = null;
  for (const [name, count] of continentCounts.entries()) {
    if (!mostVisitedContinent || count > mostVisitedContinent.count) {
      mostVisitedContinent = { name, count };
    }
  }

  const timeline: TimelineTripEntry[] = [...trips]
    .sort((a, b) => {
      if (a.inicio && b.inicio) return b.inicio.localeCompare(a.inicio);
      if (a.inicio) return -1;
      if (b.inicio) return 1;
      return a.nome.localeCompare(b.nome, 'pt-BR');
    })
    .map((trip) => {
      const tripDests = destsByTrip.get(trip.id) ?? [];
      const destinationNames: string[] = [];
      const countrySet = new Set<string>();
      for (const d of tripDests) {
        const city = cityById.get(d.cityId);
        if (city) {
          destinationNames.push(city.nome);
          const countryName = countryByIso2.get(city.countryIso2)?.nome;
          if (countryName) countrySet.add(countryName);
        }
      }
      return {
        trip,
        year: trip.inicio ? trip.inicio.slice(0, 4) : 'Sem data',
        days: calculateInclusiveDays(trip.inicio, trip.fim),
        destinationNames,
        countryNames: Array.from(countrySet),
      };
    });

  const yearMap = new Map<string, { tripCount: number; countries: Set<string> }>();
  for (const entry of timeline) {
    if (entry.year === 'Sem data' || entry.trip.status === 'cancelada') continue;
    const current = yearMap.get(entry.year) ?? { tripCount: 0, countries: new Set<string>() };
    current.tripCount += 1;
    for (const cname of entry.countryNames) current.countries.add(cname);
    yearMap.set(entry.year, current);
  }
  const countriesPerYear: YearStatsEntry[] = Array.from(yearMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, data]) => ({
      year,
      tripCount: data.tripCount,
      countries: Array.from(data.countries),
    }));

  const visitedCount = visitedCountries.length;
  const continentsCount = continentCounts.size;
  const brStatesCount = subdivisions.filter(
    (s) => s.countryIso2 === 'BR' && (s.status === 'visitado' || s.status === 'explorado'),
  ).length;
  const completedTripsCount = trips.filter((t) => t.status === 'concluida').length;
  const savedPlacesCount = places.filter((p) => !p.isCasa).length;

  const achievements: TravelAchievement[] = [
    {
      id: 'first-country',
      title: 'Primeiro carimbo',
      description: 'Marcar 1 país como visitado ou explorado',
      achieved: visitedCount >= 1,
      current: Math.min(visitedCount, 1),
      target: 1,
    },
    {
      id: 'five-countries',
      title: 'Cinco fronteiras',
      description: 'Alcançar 5 países no seu atlas',
      achieved: visitedCount >= 5,
      current: Math.min(visitedCount, 5),
      target: 5,
    },
    {
      id: 'ten-countries',
      title: 'Explorador de 10 países',
      description: 'Alcançar 10 países visitados ou explorados',
      achieved: visitedCount >= 10,
      current: Math.min(visitedCount, 10),
      target: 10,
    },
    {
      id: 'two-continents',
      title: 'Além do continente',
      description: 'Explorar 2 ou mais continentes',
      achieved: continentsCount >= 2,
      current: Math.min(continentsCount, 2),
      target: 2,
    },
    {
      id: 'br-five-states',
      title: 'Brasil por dentro',
      description: 'Marcar 5 estados brasileiros',
      achieved: brStatesCount >= 5,
      current: Math.min(brStatesCount, 5),
      target: 5,
    },
    {
      id: 'first-trip-done',
      title: 'Viagem concluída',
      description: 'Concluir 1 viagem planejada',
      achieved: completedTripsCount >= 1,
      current: Math.min(completedTripsCount, 1),
      target: 1,
    },
    {
      id: 'ten-places',
      title: 'Cartógrafo de pins',
      description: 'Salvar 10 pontos de interesse no mapa',
      achieved: savedPlacesCount >= 10,
      current: Math.min(savedPlacesCount, 10),
      target: 10,
    },
  ];

  return {
    totalKmApprox: Math.round(totalKm),
    totalDaysTraveled,
    mostVisitedContinent,
    countriesPerYear,
    timeline,
    achievements,
  };
}
