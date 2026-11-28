import { Injectable, Logger } from '@nestjs/common';
import {
  FaceMatchInput,
  FaceMatcherProvider,
  FaceMatchResult,
} from './face-matcher.provider.interface';

export const STUB_FACE_MATCH_SCORE = 95;
export const STUB_FACE_MATCH_THRESHOLD = 80;

@Injectable()
export class StubFaceMatcherProvider implements FaceMatcherProvider {
  private readonly logger = new Logger('StubFaceMatcherProvider');

  async match(input: FaceMatchInput): Promise<FaceMatchResult> {
    this.logger.warn(
      `[FACE STUB] match referenceDocumentId=${input.referenceDocumentId} selfieBytes=${input.selfieBase64.length}`,
    );
    return {
      matchScore: STUB_FACE_MATCH_SCORE,
      matchThreshold: STUB_FACE_MATCH_THRESHOLD,
      verified: STUB_FACE_MATCH_SCORE >= STUB_FACE_MATCH_THRESHOLD,
    };
  }
}
