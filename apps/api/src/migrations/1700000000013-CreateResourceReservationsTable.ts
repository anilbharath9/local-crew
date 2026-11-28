import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateResourceReservationsTable1700000000013 implements MigrationInterface {
  name = 'CreateResourceReservationsTable1700000000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS resource_reservations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
        resource_type VARCHAR(20) NOT NULL,
        resource_id UUID NOT NULL,
        category_id UUID NOT NULL REFERENCES service_categories(id),
        start_time TIMESTAMPTZ NOT NULL,
        end_time TIMESTAMPTZ NOT NULL,
        status VARCHAR(20) NOT NULL DEFAULT 'held',
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CHECK (resource_type IN ('staff', 'vehicle', 'equipment')),
        CHECK (status IN ('held', 'confirmed', 'released', 'expired')),
        CHECK (start_time < end_time)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_reservations_resource
      ON resource_reservations(resource_type, resource_id, start_time, end_time);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS resource_reservations CASCADE;`);
  }
}
