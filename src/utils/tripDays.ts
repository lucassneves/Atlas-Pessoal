import { DateTime } from 'luxon';
import type { City, Trip, TripDestination } from '@/types/models';

export interface TripDayOption {
  dayNumber: number;
  dateISO: string;
  shortLabel: string;
  longDateLabel: string;
  cityId?: string;
  cityName?: string;
}

export function buildTripDayOptions(
  trip: Trip | undefined,
  destinations: TripDestination[],
  cities: City[],
): TripDayOption[] {
  if (!trip?.inicio || !trip?.fim) return [];

  const start = DateTime.fromISO(trip.inicio).startOf('day').setLocale('pt-BR');
  const end = DateTime.fromISO(trip.fim).startOf('day').setLocale('pt-BR');
  if (!start.isValid || !end.isValid || end < start) return [];

  const cityById = new Map<string, City>();
  for (const c of cities) cityById.set(c.id, c);

  const sortedDests = [...destinations]
    .filter((d) => d.tripId === trip.id)
    .sort((a, b) => a.ordem - b.ordem);

  const days: TripDayOption[] = [];
  let cursor = start;
  let dayNum = 1;

  while (cursor <= end && dayNum <= 180) {
    const dateISO = cursor.toISODate()!;
    const matchingDest = sortedDests.find((d) => {
      if (!d.inicio || !d.fim) return false;
      return dateISO >= d.inicio && dateISO <= d.fim;
    });
    const fallbackDest =
      matchingDest ?? (dayNum === 1 && sortedDests.length > 0 ? sortedDests[0] : undefined);
    const city = fallbackDest ? cityById.get(fallbackDest.cityId) : undefined;

    const monthShort = cursor.toFormat('LLL').replace('.', '').toLowerCase();
    const longRaw = cursor.toLocaleString({
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    days.push({
      dayNumber: dayNum,
      dateISO,
      shortLabel: `Dia ${dayNum} · ${cursor.day} ${monthShort}${city ? ` · ${city.nome}` : ''}`,
      longDateLabel: longRaw.charAt(0).toUpperCase() + longRaw.slice(1),
      cityId: city?.id,
      cityName: city?.nome,
    });

    cursor = cursor.plus({ days: 1 });
    dayNum += 1;
  }

  return days;
}
