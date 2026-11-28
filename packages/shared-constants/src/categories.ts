export const SERVICE_CATEGORY_SLUGS = [
  'electrical',
  'plumbing',
  'cleaning',
  'car_drivers',
  'ambulance',
  'hospital',
  'paint_artists',
  'photographers',
  'interior_designers',
] as const;

export type ServiceCategorySlug = (typeof SERVICE_CATEGORY_SLUGS)[number];
