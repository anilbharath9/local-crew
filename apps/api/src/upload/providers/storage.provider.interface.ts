export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export type StorageBucketKind = 'private' | 'public';

export interface CreatePresignedPutInput {
  bucket: string;
  bucketKind: StorageBucketKind;
  storageKey: string;
  mimeType: string;
  expiresInSeconds: number;
}

export interface CreatePresignedPutResult {
  uploadUrl: string;
  /** Public CDN/object URL when bucketKind is public; omitted for private. */
  publicUrl?: string;
  expiresAt: Date;
}

export interface StorageProvider {
  createPresignedPut(
    input: CreatePresignedPutInput,
  ): Promise<CreatePresignedPutResult>;
}
