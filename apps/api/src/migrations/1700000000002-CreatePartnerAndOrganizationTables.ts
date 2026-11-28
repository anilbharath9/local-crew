import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePartnerAndOrganizationTables1700000000002 implements MigrationInterface {
  name = 'CreatePartnerAndOrganizationTables1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. organizations (must precede partners due to FK)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS organizations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        legal_name VARCHAR(255) NOT NULL,
        org_type VARCHAR(50) NOT NULL,
        gstin VARCHAR(15),
        pan VARCHAR(10),
        registration_number VARCHAR(100),
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 2. partners
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS partners (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id),
        organization_id UUID REFERENCES organizations(id),
        partner_type VARCHAR(20) NOT NULL,
        display_name VARCHAR(255) NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        onboarding_step VARCHAR(50) DEFAULT 'phone_verification',
        consent_accepted_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 3. partner_service_enrollments (category_id FK to service_categories added when Catalog tables are created)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS partner_service_enrollments (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        category_id UUID NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        approved_at TIMESTAMPTZ,
        UNIQUE(partner_id, category_id)
      );
    `);

    // 4. organization_memberships
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS organization_memberships (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        role VARCHAR(30) NOT NULL DEFAULT 'member',
        permissions JSONB DEFAULT '[]',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(organization_id, partner_id)
      );
    `);

    // Indexes
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_partners_user_id ON partners(user_id);`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_partners_organization_id ON partners(organization_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_enrollments_partner_id ON partner_service_enrollments(partner_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS idx_org_memberships_org_id ON organization_memberships(organization_id);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS organization_memberships CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS partner_service_enrollments CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS partners CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS organizations CASCADE;`);
  }
}
