import type { PlaceCategory } from '@/types/models';

export interface ActivePointDraft {
  lat: number;
  lon: number;
  title?: string;
  countryIso2?: string;
  countryName?: string;
  cityName?: string;
  typeLabel?: string;
  suggestedCategory?: PlaceCategory;
  openingHours?: string;
  website?: string;
}

export const EMPTY_EXPLORE_LIST: never[] = [];
