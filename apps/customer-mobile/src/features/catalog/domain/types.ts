export type CatalogCategory = {
  id: string;
  slug: string;
  displayName: string;
  description?: string | null;
  iconUrl?: string | null;
  sortOrder?: number;
};

export type VerificationBadge = {
  code: string;
  label: string;
};

export type PriceBand = 'budget' | 'standard' | 'premium';

export type ProviderSearchResult = {
  listingId: string;
  partnerId: string;
  partnerDisplayName: string;
  categoryId: string;
  categorySlug: string;
  subcategory: string | null;
  title: string;
  description: string | null;
  pricingModel: string;
  pricingLabel: string | null;
  leadSlaMinutes: number | null;
  offeredContactMethods: string[];
  rankScore: number;
  isSponsored: boolean;
  distanceKm: number | null;
  verificationBadges: VerificationBadge[];
  availabilityStatus: string;
  lastUpdatedAt: string | null;
  isStale: boolean;
  languages: string[];
  ratingAverage: number | null;
  offerType?:
    | 'driver_only'
    | 'vehicle_included'
    | 'photographer_only'
    | 'photo_video_package'
    | 'consultation_only'
    | 'design_and_execution'
    | null;
  extraProfile?: Record<string, unknown> | null;
  emergencyNumbers?: { national: string; regional: string } | null;
  branches?: Array<{
    id: string;
    name: string;
    addressLine1?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    contactE164?: string | null;
    totalBeds?: number | null;
  }> | null;
};

export type SearchResultPage = {
  results: ProviderSearchResult[];
  nextCursor: string | null;
  hasMore: boolean;
};

export type SearchLocation = {
  mode: 'gps' | 'city' | 'area' | 'pincode';
  lat?: number;
  lng?: number;
  city?: string;
  area?: string;
  pincode?: string;
  label: string;
};

export type SearchFilters = {
  subcategory: string;
  radiusKm: number | null;
  priceBand: PriceBand | null;
  minRating: number | null;
  verifiedOnly: boolean;
  language: string;
};
