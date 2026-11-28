import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreatePartnerCompletionProofsTable1700000000015 implements MigrationInterface {
  name = 'CreatePartnerCompletionProofsTable1700000000015';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS partner_completion_proofs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        partner_id UUID NOT NULL REFERENCES partners(id),
        image_url TEXT NOT NULL,
        storage_key TEXT NOT NULL,
        uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        reviewed_at TIMESTAMPTZ,
        reviewed_by UUID REFERENCES users(id)
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_completion_proofs_booking
      ON partner_completion_proofs(booking_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS partner_completion_proofs CASCADE;`);
  }
}
