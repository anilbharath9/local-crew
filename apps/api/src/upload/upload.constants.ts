/** Upload purpose → bucket routing and size limits (Req 50.1–50.3). */

export const KYC_EVIDENCE_TYPES = [
  'aadhaar',
  'pan',
  'driving_license',
  'facility_registration',
] as const;

export type KycEvidenceType = (typeof KYC_EVIDENCE_TYPES)[number];

export const PUBLIC_UPLOAD_PURPOSES = [
  'portfolio',
  'listing_photo',
  'lead_attachment',
  'chat_image',
] as const;

export type PublicUploadPurpose = (typeof PUBLIC_UPLOAD_PURPOSES)[number];

/** Completion proofs are stored privately (signed URL access only). */
export const PRIVATE_EXTRA_PURPOSES = ['completion_proof'] as const;

export type PrivateExtraPurpose = (typeof PRIVATE_EXTRA_PURPOSES)[number];

export const UPLOAD_PURPOSES = [
  ...KYC_EVIDENCE_TYPES,
  ...PUBLIC_UPLOAD_PURPOSES,
  ...PRIVATE_EXTRA_PURPOSES,
] as const;

export type UploadPurpose = (typeof UPLOAD_PURPOSES)[number];

export const DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const PHOTO_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export const PRESIGN_TTL_SECONDS = 900; // 15 minutes

export const DEFAULT_PRIVATE_BUCKET = 'localcrew-kyc-private';
export const DEFAULT_PUBLIC_BUCKET = 'localcrew-public-media';

export function isKycPurpose(purpose: UploadPurpose): boolean {
  return (KYC_EVIDENCE_TYPES as readonly string[]).includes(purpose);
}

export function isPrivatePurpose(purpose: UploadPurpose): boolean {
  return (
    isKycPurpose(purpose) ||
    (PRIVATE_EXTRA_PURPOSES as readonly string[]).includes(purpose)
  );
}

export function isPhotoPurpose(purpose: UploadPurpose): boolean {
  return (
    (PUBLIC_UPLOAD_PURPOSES as readonly string[]).includes(purpose) ||
    purpose === 'completion_proof'
  );
}

export function allowedMimeTypesFor(purpose: UploadPurpose): readonly string[] {
  if (isPhotoPurpose(purpose) && !isKycPurpose(purpose)) {
    return PHOTO_MIME_TYPES;
  }
  // KYC docs accept PDF + images
  return DOCUMENT_MIME_TYPES;
}

export function maxBytesFor(purpose: UploadPurpose): number {
  if (isPhotoPurpose(purpose) && !isKycPurpose(purpose)) {
    return PHOTO_MAX_BYTES;
  }
  // KYC may be PDF or photo; use document limit
  return isKycPurpose(purpose) ? DOCUMENT_MAX_BYTES : PHOTO_MAX_BYTES;
}
