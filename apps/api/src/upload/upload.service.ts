import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'crypto';
import * as nodePath from 'path';
import { mimeRequiresExifStrip, stripImageExif } from './exif.util';
import { safeUploadLogFields, sanitizeUploadLogMessage } from './log-sanitize.util';
import {
  STORAGE_PROVIDER,
  StorageProvider,
} from './providers/storage.provider.interface';
import { PresignUploadDto } from './dto/presign-upload.dto';
import {
  DEFAULT_PRIVATE_BUCKET,
  DEFAULT_PUBLIC_BUCKET,
  PRESIGN_TTL_SECONDS,
  UploadPurpose,
  allowedMimeTypesFor,
  isPrivatePurpose,
  maxBytesFor,
} from './upload.constants';

export interface PresignUploadResult {
  uploadUrl: string;
  storageKey: string;
  bucket: string;
  bucketKind: 'private' | 'public';
  expiresAt: string;
  publicUrl: string | null;
  exifStripRequired: boolean;
  malwareScan: 'stub_passed';
  headers: { 'Content-Type': string };
}

@Injectable()
export class UploadService {
  private readonly logger = new Logger(UploadService.name);

  constructor(
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
    private readonly config: ConfigService,
  ) {}

  private get privateBucket(): string {
    return this.config.get<string>(
      'S3_PRIVATE_BUCKET',
      DEFAULT_PRIVATE_BUCKET,
    );
  }

  private get publicBucket(): string {
    return this.config.get<string>('S3_PUBLIC_BUCKET', DEFAULT_PUBLIC_BUCKET);
  }

  /**
   * Validate MIME/size, route to private/public bucket, return presigned PUT URL.
   * Req 50.1–50.4
   */
  async validateAndPresignUpload(
    userId: string,
    dto: PresignUploadDto,
  ): Promise<PresignUploadResult> {
    const purpose = dto.purpose;
    const mimeType = dto.mimeType.toLowerCase().trim();
    const allowed = allowedMimeTypesFor(purpose);

    if (!allowed.includes(mimeType)) {
      throw new BadRequestException({
        code: 'UPLOAD_MIME_NOT_ALLOWED',
        message: `MIME type '${mimeType}' is not allowed for purpose '${purpose}'. Allowed: ${allowed.join(', ')}`,
        correlationId: crypto.randomUUID(),
      });
    }

    const maxBytes = maxBytesFor(purpose);
    if (dto.fileSizeBytes > maxBytes) {
      throw new BadRequestException({
        code: 'UPLOAD_FILE_TOO_LARGE',
        message: `File size ${dto.fileSizeBytes} exceeds limit of ${maxBytes} bytes for purpose '${purpose}'`,
        correlationId: crypto.randomUUID(),
      });
    }

    // Stub malware scan gate (Req 50.1) — always passes in Phase 1
    const malwareScan = await this.stubMalwareScan(mimeType, dto.fileSizeBytes);
    if (!malwareScan.passed) {
      throw new BadRequestException({
        code: 'UPLOAD_MALWARE_REJECTED',
        message: 'File failed malware scanning',
        correlationId: crypto.randomUUID(),
      });
    }

    const privateBucket = isPrivatePurpose(purpose);
    const bucketKind = privateBucket ? 'private' : 'public';
    const bucket = privateBucket ? this.privateBucket : this.publicBucket;
    const storageKey = this.buildStorageKey(userId, purpose, mimeType, dto.fileName);

    const signed = await this.storage.createPresignedPut({
      bucket,
      bucketKind,
      storageKey,
      mimeType,
      expiresInSeconds: PRESIGN_TTL_SECONDS,
    });

    // Req 50.4: never put private/KYC URLs in application logs
    const logLine = safeUploadLogFields({
      purpose,
      storageKey,
      bucketKind,
      uploadUrl: signed.uploadUrl,
    });
    this.logger.log(
      sanitizeUploadLogMessage(
        `presign ok ${logLine}`,
        this.privateBucket,
      ),
    );

    return {
      uploadUrl: signed.uploadUrl,
      storageKey,
      bucket,
      bucketKind,
      expiresAt: signed.expiresAt.toISOString(),
      publicUrl: signed.publicUrl ?? null,
      exifStripRequired: mimeRequiresExifStrip(mimeType),
      malwareScan: 'stub_passed',
      headers: { 'Content-Type': mimeType },
    };
  }

  /**
   * Strip EXIF from an image buffer before durable store (Req 50.4).
   * Call after download from staging or before re-upload when processing server-side.
   */
  async stripExifBeforeStore(buffer: Buffer): Promise<Buffer> {
    return stripImageExif(buffer);
  }

  private buildStorageKey(
    userId: string,
    purpose: UploadPurpose,
    mimeType: string,
    fileName?: string,
  ): string {
    const ext = this.extensionFor(mimeType, fileName);
    const id = crypto.randomUUID();
    const prefix = isPrivatePurpose(purpose) ? 'private' : 'public';
    return `${prefix}/${purpose}/${userId}/${id}${ext}`;
  }

  private extensionFor(mimeType: string, fileName?: string): string {
    if (fileName) {
      const fromName = nodePath.extname(fileName).toLowerCase();
      if (fromName && fromName.length <= 8) return fromName;
    }
    switch (mimeType) {
      case 'application/pdf':
        return '.pdf';
      case 'image/jpeg':
        return '.jpg';
      case 'image/png':
        return '.png';
      case 'image/webp':
        return '.webp';
      default:
        return '';
    }
  }

  private async stubMalwareScan(
    _mimeType: string,
    _fileSizeBytes: number,
  ): Promise<{ passed: boolean }> {
    return { passed: true };
  }
}
