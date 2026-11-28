import { Injectable } from '@nestjs/common';

export interface GeocodedPoint {
  lat: number;
  lng: number;
}

export interface GeocodingProvider {
  geocode(input: { city?: string; pincode?: string; address?: string }): Promise<GeocodedPoint | null>;
}

export const GEOCODING_PROVIDER = Symbol('GEOCODING_PROVIDER');

const STUB_CITY_COORDS: Record<string, GeocodedPoint> = {
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  bangalore: { lat: 12.9716, lng: 77.5946 },
  mumbai: { lat: 19.076, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.209 },
  hyderabad: { lat: 17.385, lng: 78.4867 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  pune: { lat: 18.5204, lng: 73.8567 },
};

/**
 * Phase 1 stub geocoding provider.
 * Resolves known Indian metro names when GPS coordinates are omitted.
 */
@Injectable()
export class StubGeocodingProvider implements GeocodingProvider {
  async geocode(input: {
    city?: string;
    pincode?: string;
    address?: string;
  }): Promise<GeocodedPoint | null> {
    if (input.city) {
      const normalized = input.city.trim().toLowerCase();
      if (STUB_CITY_COORDS[normalized]) {
        return STUB_CITY_COORDS[normalized];
      }
    }
    if (input.address) {
      const lowerAddr = input.address.toLowerCase();
      for (const [city, coords] of Object.entries(STUB_CITY_COORDS)) {
        if (lowerAddr.includes(city)) {
          return coords;
        }
      }
    }
    return null;
  }
}
