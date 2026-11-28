import { describe, it, expect } from 'vitest';
import { getMetadataArgsStorage } from 'typeorm';
import { VerificationStateSchema } from '@localcrew/shared-types';
import { VerificationCase } from '../src/verification/entities/verification-case.entity';
import { VerificationDocument } from '../src/verification/entities/verification-document.entity';
import { VerificationReview } from '../src/verification/entities/verification-review.entity';
import { CredentialExpiry } from '../src/verification/entities/credential-expiry.entity';
import { CreateVerificationTables1700000000009 } from '../src/migrations/1700000000009-CreateVerificationTables';

describe('Task 31: Verification entity models and migration', () => {
  it('maps the four verification tables with design-aligned columns', () => {
    const tables = getMetadataArgsStorage().tables;
    const byTarget = new Map(tables.map((t) => [t.target, t.name]));

    expect(byTarget.get(VerificationCase)).toBe('verification_cases');
    expect(byTarget.get(VerificationDocument)).toBe('verification_documents');
    expect(byTarget.get(VerificationReview)).toBe('verification_reviews');
    expect(byTarget.get(CredentialExpiry)).toBe('credential_expiries');

    const columns = getMetadataArgsStorage().columns.filter((c) => c.target === VerificationCase);
    const names = columns.map((c) => c.propertyName);
    expect(names).toEqual(
      expect.arrayContaining([
        'partnerId',
        'categoryId',
        'enrollmentId',
        'status',
        'reviewMethodology',
        'jurisdiction',
        'assignedReviewerId',
        'secondaryReviewerId',
        'submittedAt',
        'approvedAt',
        'expiresAt',
      ]),
    );

    expect(VerificationStateSchema.options).toEqual(
      expect.arrayContaining([
        'not_started',
        'draft',
        'submitted',
        'automated_precheck',
        'pending_human_review',
        'needs_correction',
        'approved',
        'rejected',
        'suspended',
        'expired',
        'revoked',
      ]),
    );
  });

  it('migration creates and drops the four verification tables', async () => {
    const sql: string[] = [];
    const queryRunner = {
      query: async (statement: string) => {
        sql.push(statement);
      },
    } as any;

    const migration = new CreateVerificationTables1700000000009();
    await migration.up(queryRunner);
    await migration.down(queryRunner);

    const joined = sql.join('\n');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS verification_cases');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS verification_documents');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS verification_reviews');
    expect(joined).toContain('CREATE TABLE IF NOT EXISTS credential_expiries');
    expect(joined).toContain('DROP TABLE IF EXISTS credential_expiries CASCADE');
    expect(joined).toContain('DROP TABLE IF EXISTS verification_cases CASCADE');
  });
});
