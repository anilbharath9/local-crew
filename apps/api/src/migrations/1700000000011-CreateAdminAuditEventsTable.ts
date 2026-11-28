import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAdminAuditEventsTable1700000000011 implements MigrationInterface {
  name = 'CreateAdminAuditEventsTable1700000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS admin_audit_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id UUID NOT NULL REFERENCES users(id),
        action VARCHAR(50) NOT NULL,
        target_type VARCHAR(30),
        target_id UUID,
        details JSONB,
        ip_address INET,
        user_agent TEXT,
        two_person_approved BOOLEAN DEFAULT false,
        approver_id UUID,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_admin_audit_events_admin_id
      ON admin_audit_events (admin_id, created_at DESC)
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_admin_audit_events_admin_id`);
    await queryRunner.query(`DROP TABLE IF EXISTS admin_audit_events`);
  }
}
