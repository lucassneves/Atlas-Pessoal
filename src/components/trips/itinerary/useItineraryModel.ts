import { useMemo } from 'react';
import type {
  Activity,
  City,
  Place,
  Trip,
  TripDestination,
} from '@/types/models';
import { formatLongDate } from '@/utils/format';
import { detectItineraryConflicts } from '@/utils/itineraryIntelligence';
import { buildTripDayOptions } from '@/utils/tripDays';

export type PreviousTripSuggestion =
  | { id: string; title: string; subtitle: string; kind: 'activity'; activity: Activity }
  | { id: string; title: string; subtitle: string; kind: 'place'; place: Place };

interface UseItineraryModelParams {
  trip: Trip;
  activities: Activity[];
  allActivities: Activity[];
  allPlaces: Place[];
  cities: City[];
  destinations: TripDestination[];
  limiteDiaCargaH: number;
}

export function useItineraryModel({
  trip,
  activities,
  allActivities,
  allPlaces,
  cities,
  destinations,
  limiteDiaCargaH,
}: UseItineraryModelParams) {
  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const placeById = useMemo(() => {
    const map = new Map<string, Place>();
    for (const p of allPlaces) map.set(p.id, p);
    return map;
  }, [allPlaces]);

  const dayOptions = useMemo(
    () => buildTripDayOptions(trip, destinations, cities),
    [trip, destinations, cities],
  );

  const counters = useMemo(() => {
    const planned = activities.filter((a) => a.situacao === 'planejada').length;
    const reserved = activities.filter((a) => a.situacao === 'reservada').length;
    const done = activities.filter((a) => a.situacao === 'realizada').length;
    const notDone = activities.filter((a) => a.situacao === 'nao_realizada').length;
    const cancelled = activities.filter((a) => a.situacao === 'cancelada').length;
    return { total: activities.length, planned, reserved, done, notDone, cancelled };
  }, [activities]);

  // Pins desta viagem que ainda não têm atividade neste roteiro
  const tripImportablePlaces = useMemo(() => {
    const linkedPlaceIds = new Set(activities.map((a) => a.placeId).filter(Boolean));
    return allPlaces.filter(
      (p) => !p.isCasa && p.tripId === trip.id && !linkedPlaceIds.has(p.id),
    );
  }, [allPlaces, activities, trip.id]);

  // Atividades 'nao_realizada' e lugares 'quero_conhecer' de outras viagens nas mesmas cidades/países
  const previousTripSuggestions = useMemo(() => {
    const tripCityIds = new Set(destinations.map((d) => d.cityId));
    const tripCountryIso2s = new Set(
      destinations.map((d) => cityById.get(d.cityId)?.countryIso2).filter(Boolean),
    );
    if (tripCityIds.size === 0) return [];

    const alreadyInThisTrip = new Set(
      activities.map((a) => a.origemSugestaoId ?? a.placeId ?? a.titulo.toLowerCase()),
    );

    const results: PreviousTripSuggestion[] = [];

    for (const act of allActivities) {
      if (act.tripId === trip.id || act.situacao !== 'nao_realizada') continue;
      const actCountry = act.cityId ? cityById.get(act.cityId)?.countryIso2 : undefined;
      const matches =
        (act.cityId && tripCityIds.has(act.cityId)) ||
        (actCountry && tripCountryIso2s.has(actCountry));
      if (!matches) continue;
      if (alreadyInThisTrip.has(act.id) || alreadyInThisTrip.has(act.titulo.toLowerCase())) continue;

      results.push({
        id: `sug-act-${act.id}`,
        title: act.titulo,
        subtitle: `Não realizada anteriormente${
          act.cityId ? ` · ${cityById.get(act.cityId)?.nome ?? ''}` : ''
        }`,
        kind: 'activity',
        activity: act,
      });
    }

    for (const p of allPlaces) {
      if (p.isCasa || p.tripId === trip.id || p.situacao !== 'quero_conhecer') continue;
      const matches =
        (p.cityId && tripCityIds.has(p.cityId)) || tripCountryIso2s.has(p.countryIso2);
      if (!matches) continue;
      if (alreadyInThisTrip.has(p.id) || alreadyInThisTrip.has(p.nome.toLowerCase())) continue;

      results.push({
        id: `sug-place-${p.id}`,
        title: p.nome,
        subtitle: `Quero conhecer${p.cityId ? ` · ${cityById.get(p.cityId)?.nome ?? ''}` : ''}`,
        kind: 'place',
        place: p,
      });
    }

    return results;
  }, [destinations, cityById, activities, allActivities, allPlaces, trip.id]);

  // Agrupar datas extras (caso haja atividades fora do intervalo inicio..fim)
  const dayBuckets = useMemo(() => {
    const knownDates = new Set(dayOptions.map((d) => d.dateISO));
    const extraDates = Array.from(
      new Set(
        activities
          .map((a) => a.data)
          .filter((d): d is string => Boolean(d) && !knownDates.has(d!)),
      ),
    ).sort();

    const extraOptions = extraDates.map((dateISO, idx) => ({
      dayNumber: dayOptions.length + idx + 1,
      dateISO,
      shortLabel: dateISO,
      longDateLabel: formatLongDate(dateISO),
      cityId: undefined,
      cityName: undefined,
    }));

    return [...dayOptions, ...extraOptions];
  }, [dayOptions, activities]);

  const conflicts = useMemo(
    () =>
      detectItineraryConflicts({
        trip,
        activities,
        places: allPlaces,
        limiteDiaCargaH,
      }),
    [trip, activities, allPlaces, limiteDiaCargaH],
  );

  const undatedActivities = useMemo(
    () => activities.filter((a) => !a.data),
    [activities],
  );

  return {
    cityById,
    placeById,
    counters,
    tripImportablePlaces,
    previousTripSuggestions,
    dayBuckets,
    conflicts,
    undatedActivities,
  };
}
