const electrical = require('../../../../assets/brand/service-electrical.jpg');
const plumbing = require('../../../../assets/brand/service-plumbing.jpg');
const cleaning = require('../../../../assets/brand/service-cleaning.jpg');
const drivers = require('../../../../assets/brand/service-drivers.jpg');
const ambulance = require('../../../../assets/brand/service-ambulance.jpg');
const hospital = require('../../../../assets/brand/service-hospital.jpg');
const paint = require('../../../../assets/brand/service-paint.jpg');
const photo = require('../../../../assets/brand/service-photo.jpg');
const interior = require('../../../../assets/brand/service-interior.jpg');
const bathroom = require('../../../../assets/brand/service-bathroom.jpg');
const kitchen = require('../../../../assets/brand/service-kitchen.jpg');
const fridge = require('../../../../assets/brand/service-fridge.jpg');

const BY_SLUG: Record<string, number> = {
  electrical,
  plumbing,
  cleaning,
  car_drivers: drivers,
  ambulance,
  hospital,
  paint_artists: paint,
  photographers: photo,
  interior_designers: interior,
};

export function serviceArt(slug: string, name: string) {
  const mapped = BY_SLUG[slug.toLowerCase()];
  if (mapped) return mapped;

  const key = `${slug} ${name}`.toLowerCase();
  if (/bath|toilet|washroom/.test(key)) return bathroom;
  if (/fridge|refrigerat|appliance/.test(key)) return fridge;
  if (/kitchen|utensil|cook|meal|dish/.test(key)) return kitchen;
  if (/clean|dust|mop|wipe|sweep|maid/.test(key)) return cleaning;
  if (/electric|wiring/.test(key)) return electrical;
  if (/plumb|pipe|faucet/.test(key)) return plumbing;
  if (/ambul/.test(key)) return ambulance;
  if (/hospital|clinic/.test(key)) return hospital;
  if (/paint/.test(key)) return paint;
  if (/photo|camera/.test(key)) return photo;
  if (/interior|design/.test(key)) return interior;
  if (/driv|cab|car/.test(key)) return drivers;
  return null;
}
