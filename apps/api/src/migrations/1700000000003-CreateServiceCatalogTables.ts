import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateServiceCatalogTables1700000000003 implements MigrationInterface {
  name = 'CreateServiceCatalogTables1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS service_categories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug VARCHAR(50) UNIQUE NOT NULL,
        display_name VARCHAR(100) NOT NULL,
        description TEXT,
        icon_url TEXT,
        sort_order INT DEFAULT 0,
        is_hidden BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS category_policy_versions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        category_id UUID NOT NULL REFERENCES service_categories(id),
        version INT NOT NULL,
        question_schema JSONB NOT NULL,
        pricing_models TEXT[] NOT NULL,
        matching_rules JSONB DEFAULT '{}',
        eligibility_requirements JSONB DEFAULT '{}',
        verification_requirements JSONB DEFAULT '{}',
        cancellation_policy JSONB DEFAULT '{}',
        sla_config JSONB DEFAULT '{}',
        effective_from TIMESTAMPTZ NOT NULL,
        effective_to TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(category_id, version)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_policy_versions_category_id
      ON category_policy_versions(category_id, effective_from DESC);
    `);

    // Link deferred FK from partner_service_enrollments.category_id -> service_categories.id
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_category_id'
        ) THEN
          ALTER TABLE partner_service_enrollments
          ADD CONSTRAINT fk_enrollments_category_id
          FOREIGN KEY (category_id) REFERENCES service_categories(id);
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE partner_service_enrollments
      DROP CONSTRAINT IF EXISTS fk_enrollments_category_id;
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS category_policy_versions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS service_categories CASCADE;`);
  }
}
