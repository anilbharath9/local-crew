import type { SearchFilters, SearchLocation } from '../../catalog/domain/types';

export const DEFAULT_LOCATION: SearchLocation = {
  mode: 'city',
  city: 'Sircilla',
  label: 'Sircilla',
  lat: 18.38,
  lng: 78.83,
};

export const DEFAULT_FILTERS: SearchFilters = {
  subcategory: '',
  radiusKm: null,
  priceBand: null,
  minRating: null,
  verifiedOnly: false,
  language: '',
};
