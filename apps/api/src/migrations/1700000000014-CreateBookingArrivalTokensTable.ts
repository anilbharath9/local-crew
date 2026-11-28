import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateBookingArrivalTokensTable1700000000014 implements MigrationInterface {
  name = 'CreateBookingArrivalTokensTable1700000000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS booking_arrival_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        token_hash VARCHAR(255) NOT NULL,
        generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        expires_at TIMESTAMPTZ NOT NULL,
        used_at TIMESTAMPTZ,
        UNIQUE (booking_id)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_arrival_tokens_booking
      ON booking_arrival_tokens(booking_id);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_arrival_tokens_expires
      ON booking_arrival_tokens(expires_at);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS booking_arrival_tokens CASCADE;`);
  }
}
