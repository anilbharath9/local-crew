export interface FaceMatchInput {
  selfieBase64: string;
  referenceDocumentUrl: string;
  referenceDocumentId: string;
}

export interface FaceMatchResult {
  matchScore: number;
  matchThreshold: number;
  verified: boolean;
}

/**
 * Server-side face template matcher (Req 14.8 / 63.3).
 * Real biometric matcher replaces the stub in later phases.
 * On-device ML Kit liveness remains a mobile-app concern.
 */
export interface FaceMatcherProvider {
  match(input: FaceMatchInput): Promise<FaceMatchResult>;
}

export const FACE_MATCHER_PROVIDER = 'FACE_MATCHER_PROVIDER';
