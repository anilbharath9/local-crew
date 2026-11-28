import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddServiceListingExtraProfile1700000000025 implements MigrationInterface {
  name = 'AddServiceListingExtraProfile1700000000025';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE service_listings
      ADD COLUMN IF NOT EXISTS extra_profile JSONB NOT NULL DEFAULT '{}'::jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE service_listings
      DROP COLUMN IF EXISTS extra_profile
    `);
  }
}
