import {
  DEFAULT_PRIVATE_BUCKET,
  isPrivatePurpose,
  UploadPurpose,
} from './upload.constants';

const PRIVATE_URL_PATTERN =
  /https?:\/\/[^\s"']*(?:kyc-private|private)[^\s"']*/gi;

/**
 * Redact private-bucket URLs from log / analytics strings (Req 50.4).
 */
export function sanitizeUploadLogMessage(
  message: string,
  privateBucketName: string = DEFAULT_PRIVATE_BUCKET,
): string {
  const bucketEscaped = privateBucketName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bucketPattern = new RegExp(
    `https?:\\/\\/[^\\s"']*${bucketEscaped}[^\\s"']*`,
    'gi',
  );
  return message
    .replace(bucketPattern, '[REDACTED_PRIVATE_UPLOAD_URL]')
    .replace(PRIVATE_URL_PATTERN, '[REDACTED_PRIVATE_UPLOAD_URL]');
}

/**
 * Safe summary for UploadService logs — never includes private PUT URLs for KYC.
 */
export function safeUploadLogFields(input: {
  purpose: UploadPurpose;
  storageKey: string;
  bucketKind: 'private' | 'public';
  uploadUrl?: string;
}): string {
  const base = `purpose=${input.purpose} bucketKind=${input.bucketKind} key=${input.storageKey}`;
  if (isPrivatePurpose(input.purpose) || input.bucketKind === 'private') {
    return base;
  }
  if (input.uploadUrl) {
    return `${base} uploadUrl=${input.uploadUrl}`;
  }
  return base;
}
