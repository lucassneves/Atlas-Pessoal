import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import type {
  Activity,
  BudgetLine,
  Expense,
  Lodging,
  Memory,
  PackingItem,
  Place,
  PracticalInfo,
  Task,
  TransportLeg,
  TravelDoc,
  Trip,
  TripDestination,
} from '@/types/models';

export function useTripData(id: string, aba: string) {
  const tripRows = useLiveQuery(
    async (): Promise<Trip[]> =>
      id ? db.trips.where('id').equals(id).toArray() : [],
    [id],
  );
  const trip = tripRows?.[0];
  const loading = tripRows === undefined;

  const allTrips = useLiveQuery(() => db.trips.toArray(), [], [] as Trip[]);
  const settings = useLiveQuery(() => db.settings.get('singleton'));
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], []);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], []);
  const cities = useLiveQuery(() => db.cities.toArray(), [], []);

  const destinations = useLiveQuery(
    async (): Promise<TripDestination[]> =>
      id ? db.tripDestinations.where('tripId').equals(id).sortBy('ordem') : [],
    [id],
    [] as TripDestination[],
  );
  const legs = useLiveQuery(
    async (): Promise<TransportLeg[]> =>
      id ? db.transportLegs.where('tripId').equals(id).toArray() : [],
    [id],
    [] as TransportLeg[],
  );
  const lodgings = useLiveQuery(
    async (): Promise<Lodging[]> =>
      id ? db.lodgings.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Lodging[],
  );
  const activities = useLiveQuery(
    async (): Promise<Activity[]> =>
      id ? db.activities.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Activity[],
  );
  const places = useLiveQuery(
    async (): Promise<Place[]> =>
      id ? db.places.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Place[],
  );
  const docs = useLiveQuery(
    async (): Promise<TravelDoc[]> =>
      id ? db.travelDocs.where('tripId').equals(id).toArray() : [],
    [id],
    [] as TravelDoc[],
  );
  const tasks = useLiveQuery(
    async (): Promise<Task[]> =>
      id ? db.tasks.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Task[],
  );
  const packingItems = useLiveQuery(
    async (): Promise<PackingItem[]> =>
      id ? db.packingItems.where('tripId').equals(id).toArray() : [],
    [id],
    [] as PackingItem[],
  );
  const practicalInfos = useLiveQuery(
    async (): Promise<PracticalInfo[]> =>
      id ? db.practicalInfos.where('tripId').equals(id).toArray() : [],
    [id],
    [] as PracticalInfo[],
  );
  const budgetLines = useLiveQuery(
    async (): Promise<BudgetLine[]> =>
      id ? db.budgetLines.where('tripId').equals(id).toArray() : [],
    [id],
    [] as BudgetLine[],
  );
  const memories = useLiveQuery(
    async (): Promise<Memory[]> =>
      id ? db.memories.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Memory[],
  );
  const expenses = useLiveQuery(
    async (): Promise<Expense[]> =>
      id ? db.expenses.where('tripId').equals(id).toArray() : [],
    [id],
    [] as Expense[],
  );

  // Carregamentos globais apenas quando a aba ativa realmente precisa
  const personalDocs = useLiveQuery(
    async (): Promise<TravelDoc[]> =>
      aba === 'resumo' ? db.travelDocs.where('escopo').equals('pessoal').toArray() : [],
    [aba],
    [] as TravelDoc[],
  );

  const summaryDocs = useMemo(() => {
    const byId = new Map<string, TravelDoc>();
    for (const d of docs) byId.set(d.id, d);
    for (const d of personalDocs) byId.set(d.id, d);
    return Array.from(byId.values());
  }, [docs, personalDocs]);

  const allDestinations = useLiveQuery(
    async (): Promise<TripDestination[]> =>
      aba === 'lugares' ? db.tripDestinations.toArray() : [],
    [aba],
    [] as TripDestination[],
  );
  const allActivities = useLiveQuery(
    async (): Promise<Activity[]> =>
      aba === 'roteiro' ? db.activities.toArray() : [],
    [aba],
    [] as Activity[],
  );
  const allPlaces = useLiveQuery(
    async (): Promise<Place[]> =>
      aba === 'roteiro' ? db.places.toArray() : [],
    [aba],
    [] as Place[],
  );
  const allDocs = useLiveQuery(
    async (): Promise<TravelDoc[]> =>
      aba === 'documentos' ? db.travelDocs.toArray() : [],
    [aba],
    [] as TravelDoc[],
  );
  const allTasks = useLiveQuery(
    async (): Promise<Task[]> =>
      aba === 'checklist' ? db.tasks.toArray() : [],
    [aba],
    [] as Task[],
  );
  const allPackingItems = useLiveQuery(
    async (): Promise<PackingItem[]> =>
      aba === 'checklist' ? db.packingItems.toArray() : [],
    [aba],
    [] as PackingItem[],
  );

  return {
    trip,
    loading,
    allTrips,
    settings,
    countries,
    subdivisions,
    cities,
    destinations,
    allDestinations,
    legs,
    lodgings,
    activities,
    allActivities,
    places,
    allPlaces,
    docs,
    summaryDocs,
    allDocs,
    tasks,
    allTasks,
    packingItems,
    allPackingItems,
    practicalInfos,
    budgetLines,
    memories,
    expenses,
  };
}
