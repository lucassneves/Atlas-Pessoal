export interface ActivePointDraft {
  lat: number;
  lon: number;
  title?: string;
  countryIso2?: string;
  countryName?: string;
  cityName?: string;
}

export const EMPTY_EXPLORE_LIST: never[] = [];
