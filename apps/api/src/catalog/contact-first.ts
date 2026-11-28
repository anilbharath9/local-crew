/**
 * Contact-first Direct Call / Request Callback applies to all categories
 * except Hospital Discovery (informational listing only) — Req 6.4–6.6, 37.8.
 */

export const CONTACT_FIRST_CATEGORY_SLUGS = [
  'electrical',
  'plumbing',
  'cleaning',
  'car_drivers',
  'ambulance',
  'paint_artists',
  'photographers',
  'interior_designers',
] as const;

export type ContactFirstCategorySlug = (typeof CONTACT_FIRST_CATEGORY_SLUGS)[number];

export const HOSPITAL_CATEGORY_SLUG = 'hospital' as const;

export function isContactFirstCategory(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return (CONTACT_FIRST_CATEGORY_SLUGS as readonly string[]).includes(slug);
}

export function isHospitalInformationalCategory(slug: string | null | undefined): boolean {
  return slug === HOSPITAL_CATEGORY_SLUG;
}
