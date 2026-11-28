import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePartnerDutySessionsTable1700000000021 implements MigrationInterface {
  name = 'CreatePartnerDutySessionsTable1700000000021';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS partner_duty_sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
        started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        ended_at TIMESTAMPTZ,
        device_id UUID REFERENCES devices(id),
        total_distance_m INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_partner_duty_sessions_partner
      ON partner_duty_sessions(partner_id, started_at DESC);
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_duty_sessions_open
      ON partner_duty_sessions(partner_id)
      WHERE ended_at IS NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS partner_duty_sessions CASCADE;`);
  }
}
