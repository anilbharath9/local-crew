import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp from 'sharp';
import { UploadService } from '../src/upload/upload.service';
import { StubStorageProvider } from '../src/upload/providers/stub-storage.provider';
import {
  DOCUMENT_MAX_BYTES,
  PHOTO_MAX_BYTES,
  DEFAULT_PRIVATE_BUCKET,
  DEFAULT_PUBLIC_BUCKET,
} from '../src/upload/upload.constants';
import {
  sanitizeUploadLogMessage,
  safeUploadLogFields,
} from '../src/upload/log-sanitize.util';
import { stripImageExif, mimeRequiresExifStrip } from '../src/upload/exif.util';

const userId = '11111111-1111-4111-8111-111111111111';

function mockConfig(overrides: Record<string, string> = {}): ConfigService {
  const values: Record<string, string> = {
    S3_PRIVATE_BUCKET: DEFAULT_PRIVATE_BUCKET,
    S3_PUBLIC_BUCKET: DEFAULT_PUBLIC_BUCKET,
    ...overrides,
  };
  return {
    get: vi.fn((key: string, fallback?: string) => values[key] ?? fallback),
  } as unknown as ConfigService;
}

describe('UploadModule (Task 58)', () => {
  let service: UploadService;
  let storage: StubStorageProvider;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    storage = new StubStorageProvider();
    service = new UploadService(storage, mockConfig());
    logSpy = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  describe('validateAndPresignUpload — MIME & size', () => {
    it('rejects disallowed MIME for KYC', async () => {
      await expect(
        service.validateAndPresignUpload(userId, {
          purpose: 'aadhaar',
          mimeType: 'application/zip',
          fileSizeBytes: 1024,
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects photo over 5 MB', async () => {
      await expect(
        service.validateAndPresignUpload(userId, {
          purpose: 'portfolio',
          mimeType: 'image/jpeg',
          fileSizeBytes: PHOTO_MAX_BYTES + 1,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'UPLOAD_FILE_TOO_LARGE' }),
      });
    });

    it('rejects document over 10 MB', async () => {
      await expect(
        service.validateAndPresignUpload(userId, {
          purpose: 'pan',
          mimeType: 'application/pdf',
          fileSizeBytes: DOCUMENT_MAX_BYTES + 1,
        }),
      ).rejects.toMatchObject({
        response: expect.objectContaining({ code: 'UPLOAD_FILE_TOO_LARGE' }),
      });
    });

    it('allows PDF under 10 MB for KYC', async () => {
      const result = await service.validateAndPresignUpload(userId, {
        purpose: 'driving_license',
        mimeType: 'application/pdf',
        fileSizeBytes: 2 * 1024 * 1024,
        fileName: 'dl.pdf',
      });
      expect(result.bucketKind).toBe('private');
      expect(result.bucket).toBe(DEFAULT_PRIVATE_BUCKET);
      expect(result.uploadUrl).toContain(DEFAULT_PRIVATE_BUCKET);
      expect(result.publicUrl).toBeNull();
      expect(result.malwareScan).toBe('stub_passed');
    });
  });

  describe('bucket routing', () => {
    it('routes aadhaar/pan/driving_license/facility_registration to private', async () => {
      for (const purpose of [
        'aadhaar',
        'pan',
        'driving_license',
        'facility_registration',
      ] as const) {
        const result = await service.validateAndPresignUpload(userId, {
          purpose,
          mimeType: 'image/jpeg',
          fileSizeBytes: 100_000,
        });
        expect(result.bucketKind).toBe('private');
        expect(result.bucket).toBe(DEFAULT_PRIVATE_BUCKET);
        expect(result.storageKey).toMatch(new RegExp(`^private/${purpose}/`));
        expect(result.publicUrl).toBeNull();
      }
    });

    it('routes portfolio and listing_photo to public', async () => {
      for (const purpose of ['portfolio', 'listing_photo'] as const) {
        const result = await service.validateAndPresignUpload(userId, {
          purpose,
          mimeType: 'image/png',
          fileSizeBytes: 200_000,
        });
        expect(result.bucketKind).toBe('public');
        expect(result.bucket).toBe(DEFAULT_PUBLIC_BUCKET);
        expect(result.storageKey).toMatch(new RegExp(`^public/${purpose}/`));
        expect(result.publicUrl).toContain(DEFAULT_PUBLIC_BUCKET);
      }
    });

    it('routes completion_proof to private', async () => {
      const result = await service.validateAndPresignUpload(userId, {
        purpose: 'completion_proof',
        mimeType: 'image/jpeg',
        fileSizeBytes: 150_000,
      });
      expect(result.bucketKind).toBe('private');
      expect(result.exifStripRequired).toBe(true);
    });
  });

  describe('Req 50.4 — private KYC URLs never appear in logs', () => {
    it('application logs contain no private S3 URL after KYC presign', async () => {
      const result = await service.validateAndPresignUpload(userId, {
        purpose: 'aadhaar',
        mimeType: 'image/jpeg',
        fileSizeBytes: 50_000,
      });

      expect(result.uploadUrl).toContain(DEFAULT_PRIVATE_BUCKET);

      const allLogArgs = logSpy.mock.calls.map((c) => String(c[0])).join('\n');
      expect(allLogArgs).not.toContain(result.uploadUrl);
      expect(allLogArgs).not.toMatch(
        new RegExp(`https://[^\\s]*${DEFAULT_PRIVATE_BUCKET}`, 'i'),
      );
      expect(allLogArgs).toContain('purpose=aadhaar');
      expect(allLogArgs).toContain(result.storageKey);
    });

    it('sanitizeUploadLogMessage redacts private bucket URLs', () => {
      const dirty = `uploaded https://${DEFAULT_PRIVATE_BUCKET}.s3.ap-south-1.amazonaws.com/private/aadhaar/x.jpg?sig=abc`;
      const clean = sanitizeUploadLogMessage(dirty);
      expect(clean).not.toContain(DEFAULT_PRIVATE_BUCKET);
      expect(clean).toContain('[REDACTED_PRIVATE_UPLOAD_URL]');
    });

    it('safeUploadLogFields omits uploadUrl for private purposes', () => {
      const line = safeUploadLogFields({
        purpose: 'pan',
        storageKey: 'private/pan/u/1.pdf',
        bucketKind: 'private',
        uploadUrl: `https://${DEFAULT_PRIVATE_BUCKET}.s3.amazonaws.com/x`,
      });
      expect(line).not.toContain('https://');
      expect(line).toContain('key=private/pan/u/1.pdf');
    });
  });

  describe('EXIF stripping', () => {
    it('mimeRequiresExifStrip is true for images', () => {
      expect(mimeRequiresExifStrip('image/jpeg')).toBe(true);
      expect(mimeRequiresExifStrip('application/pdf')).toBe(false);
    });

    it('stripImageExif removes EXIF orientation metadata', async () => {
      // Minimal JPEG with EXIF Orientation tag via sharp
      const withExif = await sharp({
        create: {
          width: 8,
          height: 8,
          channels: 3,
          background: { r: 20, g: 40, b: 60 },
        },
      })
        .jpeg()
        .withMetadata({ orientation: 6 })
        .toBuffer();

      const before = await sharp(withExif).metadata();
      expect(before.orientation).toBe(6);

      const stripped = await stripImageExif(withExif);
      const after = await sharp(stripped).metadata();
      expect(after.orientation).toBeUndefined();

      const viaService = await service.stripExifBeforeStore(withExif);
      const viaMeta = await sharp(viaService).metadata();
      expect(viaMeta.orientation).toBeUndefined();
    });
  });
});
