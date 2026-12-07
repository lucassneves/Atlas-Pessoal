import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import type {
  Activity,
  Lodging,
  PracticalInfo,
  Task,
  TransportLeg,
  TravelDoc,
  TripDestination,
} from '@/types/models';
import { resolveActiveOnTrip } from '@/utils/onTripMode';

export function useOnTripData(todayISO: string) {
  const trips = useLiveQuery(() => db.trips.toArray(), []);
  const settingsRows = useLiveQuery(
    () => db.settings.where('id').equals('singleton').toArray(),
    [],
  );
  const cities = useLiveQuery(() => db.cities.toArray(), []);

  const settings = settingsRows?.[0];

  const activeTrip = useMemo(
    () => (trips ? resolveActiveOnTrip(trips, settings, todayISO) : undefined),
    [trips, settings, todayISO],
  );

  const activeTripId = activeTrip?.id;

  const destinations = useLiveQuery(
    async (): Promise<TripDestination[]> =>
      activeTripId
        ? db.tripDestinations.where('tripId').equals(activeTripId).toArray()
        : [],
    [activeTripId],
  );

  const activities = useLiveQuery(
    async (): Promise<Activity[]> =>
      activeTripId ? db.activities.where('tripId').equals(activeTripId).toArray() : [],
    [activeTripId],
  );

  const transportLegs = useLiveQuery(
    async (): Promise<TransportLeg[]> =>
      activeTripId
        ? db.transportLegs.where('tripId').equals(activeTripId).toArray()
        : [],
    [activeTripId],
  );

  const lodgings = useLiveQuery(
    async (): Promise<Lodging[]> =>
      activeTripId ? db.lodgings.where('tripId').equals(activeTripId).toArray() : [],
    [activeTripId],
  );

  const docs = useLiveQuery(async (): Promise<TravelDoc[]> => {
    if (!activeTripId) return [];
    const [tripDocsList, personalDocsList] = await Promise.all([
      db.travelDocs.where('tripId').equals(activeTripId).toArray(),
      db.travelDocs.where('escopo').equals('pessoal').toArray(),
    ]);
    const byId = new Map<string, TravelDoc>();
    for (const d of tripDocsList) byId.set(d.id, d);
    for (const d of personalDocsList) byId.set(d.id, d);
    return Array.from(byId.values());
  }, [activeTripId]);

  const tasks = useLiveQuery(
    async (): Promise<Task[]> =>
      activeTripId ? db.tasks.where('tripId').equals(activeTripId).toArray() : [],
    [activeTripId],
  );

  const practicalInfos = useLiveQuery(
    async (): Promise<PracticalInfo[]> =>
      activeTripId
        ? db.practicalInfos.where('tripId').equals(activeTripId).toArray()
        : [],
    [activeTripId],
  );

  const loading =
    trips === undefined ||
    settingsRows === undefined ||
    cities === undefined ||
    (activeTripId !== undefined &&
      (destinations === undefined ||
        activities === undefined ||
        transportLegs === undefined ||
        lodgings === undefined ||
        docs === undefined ||
        tasks === undefined ||
        practicalInfos === undefined));

  return {
    trips: trips ?? [],
    settings,
    cities: cities ?? [],
    activeTrip,
    destinations: destinations ?? [],
    activities: activities ?? [],
    transportLegs: transportLegs ?? [],
    lodgings: lodgings ?? [],
    docs: docs ?? [],
    tasks: tasks ?? [],
    practicalInfos: practicalInfos ?? [],
    loading,
  };
}
