import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  CreatePresignedPutInput,
  CreatePresignedPutResult,
  StorageProvider,
} from './storage.provider.interface';

/**
 * Phase 1 stub: returns S3-shaped presigned PUT URLs without calling AWS.
 * Real S3 wiring can replace this provider when USE_STUB_UPLOADS=false.
 */
@Injectable()
export class StubStorageProvider implements StorageProvider {
  private readonly logger = new Logger(StubStorageProvider.name);

  async createPresignedPut(
    input: CreatePresignedPutInput,
  ): Promise<CreatePresignedPutResult> {
    const expiresAt = new Date(Date.now() + input.expiresInSeconds * 1000);
    const signature = crypto
      .createHash('sha256')
      .update(`${input.bucket}:${input.storageKey}:${expiresAt.toISOString()}`)
      .digest('hex')
      .slice(0, 32);

    const host = `${input.bucket}.s3.ap-south-1.amazonaws.com`;
    const uploadUrl =
      `https://${host}/${encodeURIComponent(input.storageKey).replace(/%2F/g, '/')}` +
      `?X-Amz-Algorithm=AWS4-HMAC-SHA256` +
      `&X-Amz-Expires=${input.expiresInSeconds}` +
      `&X-Amz-Signature=stub_${signature}` +
      `&X-Amz-Content-Type=${encodeURIComponent(input.mimeType)}`;

    // Never log private upload URLs (Req 50.4) — key + kind only.
    this.logger.debug(
      `[UPLOAD STUB] presign bucketKind=${input.bucketKind} key=${input.storageKey}`,
    );

    const result: CreatePresignedPutResult = {
      uploadUrl,
      expiresAt,
    };

    if (input.bucketKind === 'public') {
      result.publicUrl = `https://${host}/${input.storageKey}`;
    }

    return result;
  }
}
