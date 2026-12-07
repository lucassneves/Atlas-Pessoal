import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { DEFAULT_HOME } from '@/data/geoCatalog';
import { db } from '@/db/database';
import { EMPTY_EXPLORE_LIST } from '@/pages/explore/types';
import type { Activity, City, Country, Place, Trip } from '@/types/models';

export function useExploreData() {
  const countries = useLiveQuery(() => db.countries.orderBy('nome').toArray(), [], EMPTY_EXPLORE_LIST);
  const subdivisions = useLiveQuery(() => db.subdivisions.toArray(), [], EMPTY_EXPLORE_LIST);
  const cities = useLiveQuery(() => db.cities.toArray(), [], EMPTY_EXPLORE_LIST);
  const placesRaw = useLiveQuery(() => db.places.toArray(), []);
  const placesLoaded = placesRaw !== undefined;
  const places: Place[] = placesRaw ?? EMPTY_EXPLORE_LIST;
  const trips = useLiveQuery(() => db.trips.toArray(), [], EMPTY_EXPLORE_LIST);
  const destinations = useLiveQuery(() => db.tripDestinations.toArray(), [], EMPTY_EXPLORE_LIST);
  const activities = useLiveQuery(() => db.activities.toArray(), [], EMPTY_EXPLORE_LIST);
  const routeLines = useLiveQuery(() => db.routeLines.toArray(), [], EMPTY_EXPLORE_LIST);
  const settings = useLiveQuery(() => db.settings.get('singleton'));

  const homeCoords = settings?.casa ?? DEFAULT_HOME;

  const countryByIso2 = useMemo(() => {
    const map = new Map<string, Country>();
    for (const c of countries) map.set(c.iso2, c);
    return map;
  }, [countries]);

  const cityById = useMemo(() => {
    const map = new Map<string, City>();
    for (const c of cities) map.set(c.id, c);
    return map;
  }, [cities]);

  const tripById = useMemo(() => {
    const map = new Map<string, Trip>();
    for (const t of trips) map.set(t.id, t);
    return map;
  }, [trips]);

  const activityById = useMemo(() => {
    const map = new Map<string, Activity>();
    for (const a of activities) map.set(a.id, a);
    return map;
  }, [activities]);

  return {
    countries,
    subdivisions,
    cities,
    places,
    placesLoaded,
    trips,
    destinations,
    activities,
    routeLines,
    homeCoords,
    countryByIso2,
    cityById,
    tripById,
    activityById,
  };
}
