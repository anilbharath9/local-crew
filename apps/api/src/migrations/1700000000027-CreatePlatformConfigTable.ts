import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePlatformConfigTable1700000000027 implements MigrationInterface {
  name = 'CreatePlatformConfigTable1700000000027';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS platform_config (
        key VARCHAR(100) PRIMARY KEY,
        value JSONB NOT NULL DEFAULT '{}'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      INSERT INTO platform_config (key, value)
      VALUES (
        'platform_incidents',
        '[]'::jsonb
      )
      ON CONFLICT (key) DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS platform_config`);
  }
}
