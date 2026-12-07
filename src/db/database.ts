import Dexie, { type EntityTable } from 'dexie';
import type {
  Activity,
  BudgetLine,
  City,
  Country,
  Expense,
  Lodging,
  Memory,
  Place,
  PracticalInfo,
  PackingItem,
  RouteLine,
  Settings,
  Subdivision,
  Task,
  TransportLeg,
  TravelDoc,
  Trip,
  TripDestination,
  Wish,
} from '@/types/models';

export const SCHEMA_VERSION = 1;

export class AtlasPessoalDB extends Dexie {
  countries!: EntityTable<Country, 'iso2'>;
  subdivisions!: EntityTable<Subdivision, 'id'>;
  cities!: EntityTable<City, 'id'>;
  trips!: EntityTable<Trip, 'id'>;
  tripDestinations!: EntityTable<TripDestination, 'id'>;
  places!: EntityTable<Place, 'id'>;
  activities!: EntityTable<Activity, 'id'>;
  transportLegs!: EntityTable<TransportLeg, 'id'>;
  lodgings!: EntityTable<Lodging, 'id'>;
  travelDocs!: EntityTable<TravelDoc, 'id'>;
  tasks!: EntityTable<Task, 'id'>;
  packingItems!: EntityTable<PackingItem, 'id'>;
  practicalInfos!: EntityTable<PracticalInfo, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  budgetLines!: EntityTable<BudgetLine, 'id'>;
  memories!: EntityTable<Memory, 'id'>;
  wishes!: EntityTable<Wish, 'id'>;
  routeLines!: EntityTable<RouteLine, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name = 'AtlasPessoalDB') {
    super(name);

    this.version(SCHEMA_VERSION).stores({
      countries: 'iso2, status, continente, isTerritorio, nome',
      subdivisions: 'id, countryIso2, tipo, status, nome',
      cities: 'id, countryIso2, subdivisionId, status, nome',
      trips: 'id, status, inicio, fim, nome',
      tripDestinations: 'id, tripId, cityId, ordem',
      places: 'id, countryIso2, cityId, tripId, situacao, categoria, isCasa',
      activities: 'id, tripId, placeId, cityId, data, situacao',
      transportLegs: 'id, tripId, tipo, partidaISO, situacao',
      lodgings: 'id, tripId, cityId, checkIn, checkOut, situacao',
      travelDocs: 'id, escopo, tripId, tipo, situacao, validade',
      tasks: 'id, tripId, feita, prioridade, prazo',
      packingItems: 'id, tripId, categoria, ok',
      practicalInfos: 'id, tripId, categoria, countryIso2',
      expenses: 'id, tripId, cityId, status, categoria, data, origemPlaceId, origemActivityId',
      budgetLines: 'id, tripId, categoria, cityId',
      memories: 'id, tripId, placeId, data, favorita',
      wishes: 'id, countryIso2, cityId, prioridade',
      routeLines: 'id, tripId, data',
      settings: 'id',
    });
  }
}

export function createDatabase(name?: string): AtlasPessoalDB {
  return new AtlasPessoalDB(name);
}

export const db = createDatabase();
