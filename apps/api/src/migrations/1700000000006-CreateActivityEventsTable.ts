import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateActivityEventsTable1700000000006 implements MigrationInterface {
  name = 'CreateActivityEventsTable1700000000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS activity_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        entity_type VARCHAR(30) NOT NULL,
        entity_id UUID NOT NULL,
        actor_id UUID,
        actor_type VARCHAR(10) NOT NULL,
        from_state VARCHAR(30),
        to_state VARCHAR(30) NOT NULL,
        reason TEXT,
        source VARCHAR(20) NOT NULL,
        idempotency_key VARCHAR(255),
        correlation_id UUID NOT NULL,
        metadata JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_activity_events_entity
      ON activity_events(entity_type, entity_id, created_at);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS activity_events CASCADE;`);
  }
}
