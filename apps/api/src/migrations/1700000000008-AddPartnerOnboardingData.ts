import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPartnerOnboardingData1700000000008 implements MigrationInterface {
  name = 'AddPartnerOnboardingData1700000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE partners
      ADD COLUMN IF NOT EXISTS onboarding_data JSONB NOT NULL DEFAULT '{}'::jsonb;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE partners
      DROP COLUMN IF EXISTS onboarding_data;
    `);
  }
}
