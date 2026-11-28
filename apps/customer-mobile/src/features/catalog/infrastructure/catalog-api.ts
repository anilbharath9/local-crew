import { apiFetch } from '../../../shared/api/client';
import type {
  CatalogCategory,
  PriceBand,
  SearchLocation,
  SearchResultPage,
} from '../domain/types';

export class CatalogApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'CatalogApiError';
    this.status = status;
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | { message?: string } };
    if (typeof body.message === 'string') return body.message;
    if (body.message && typeof body.message === 'object' && body.message.message) {
      return body.message.message;
    }
  } catch {
    // ignore
  }
  return `Request failed (${response.status})`;
}

/** Public anonymous browse (Req 3.1). */
export async function fetchCategories(): Promise<CatalogCategory[]> {
  const response = await apiFetch('/catalog/categories', { skipAuth: true });
  if (!response.ok) {
    throw new CatalogApiError(response.status, await readError(response));
  }
  const body = (await response.json()) as { categories: CatalogCategory[] };
  return body.categories ?? [];
}

export type SearchProvidersInput = {
  category: string;
  location: SearchLocation;
  subcategory?: string;
  radiusKm?: number | null;
  priceBand?: PriceBand | null;
  minRating?: number | null;
  verifiedOnly?: boolean;
  language?: string;
  limit?: number;
};

/** Public provider search — no auth required (Req 3.1, 4.2, 4.3). */
export async function searchProviders(input: SearchProvidersInput): Promise<SearchResultPage> {
  const params = new URLSearchParams();
  params.set('category', input.category);

  if (input.location.lat != null && input.location.lng != null) {
    params.set('lat', String(input.location.lat));
    params.set('lng', String(input.location.lng));
  }
  if (input.location.city) params.set('city', input.location.city);
  if (input.location.area) params.set('area', input.location.area);
  if (input.location.pincode) params.set('pincode', input.location.pincode);

  if (input.subcategory) params.set('subcategory', input.subcategory);
  if (input.radiusKm != null) params.set('radiusKm', String(input.radiusKm));
  if (input.priceBand) params.set('priceBand', input.priceBand);
  if (input.minRating != null) params.set('minRating', String(input.minRating));
  if (input.verifiedOnly) params.set('verifiedOnly', 'true');
  if (input.language?.trim()) params.set('language', input.language.trim());
  if (input.limit) params.set('limit', String(input.limit));

  const response = await apiFetch(`/search/providers?${params.toString()}`, { skipAuth: true });
  if (!response.ok) {
    throw new CatalogApiError(response.status, await readError(response));
  }
  return (await response.json()) as SearchResultPage;
}
