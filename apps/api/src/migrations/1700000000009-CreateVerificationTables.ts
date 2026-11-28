import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVerificationTables1700000000009 implements MigrationInterface {
  name = 'CreateVerificationTables1700000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS verification_cases (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        category_id UUID NOT NULL REFERENCES service_categories(id),
        enrollment_id UUID NOT NULL REFERENCES partner_service_enrollments(id),
        status VARCHAR(30) NOT NULL DEFAULT 'not_started',
        review_methodology JSONB,
        jurisdiction VARCHAR(50),
        assigned_reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
        secondary_reviewer_id UUID REFERENCES users(id) ON DELETE SET NULL,
        submitted_at TIMESTAMPTZ,
        approved_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS verification_documents (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
        evidence_type VARCHAR(50) NOT NULL,
        document_url TEXT NOT NULL,
        issuer VARCHAR(100),
        issue_date DATE,
        expiry_date DATE,
        authenticity_status VARCHAR(20),
        ocr_data JSONB,
        digilocker_reference VARCHAR(255),
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS verification_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
        reviewer_id UUID NOT NULL REFERENCES users(id),
        decision VARCHAR(20) NOT NULL,
        notes TEXT,
        checklist_results JSONB,
        reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS credential_expiries (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
        credential_type VARCHAR(50) NOT NULL,
        expiry_date DATE NOT NULL,
        recheck_due_at TIMESTAMPTZ NOT NULL,
        notification_sent BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_verification_cases_partner_id ON verification_cases(partner_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_verification_cases_enrollment_id ON verification_cases(enrollment_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_verification_cases_status ON verification_cases(status);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_verification_documents_case_id ON verification_documents(verification_case_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_verification_reviews_case_id ON verification_reviews(verification_case_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_credential_expiries_case_id ON credential_expiries(verification_case_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_credential_expiries_recheck_due_at ON credential_expiries(recheck_due_at);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS credential_expiries CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS verification_reviews CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS verification_documents CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS verification_cases CASCADE;`);
  }
}
