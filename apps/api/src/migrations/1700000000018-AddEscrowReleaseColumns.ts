import { MigrationInterface, QueryRunner } from 'typeorm';

/** Task 53 — escrow auto-release scheduling (Req 40.4). */
export class AddEscrowReleaseColumns1700000000018 implements MigrationInterface {
  name = 'AddEscrowReleaseColumns1700000000018';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE payment_intents
        ADD COLUMN IF NOT EXISTS escrow_release_due_at TIMESTAMPTZ,
        ADD COLUMN IF NOT EXISTS escrow_released_at TIMESTAMPTZ
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payment_intents_escrow_release_due
        ON payment_intents (escrow_release_due_at)
      WHERE escrow_held = true AND escrow_released_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payment_intents_escrow_release_due`);
    await queryRunner.query(`
      ALTER TABLE payment_intents
        DROP COLUMN IF EXISTS escrow_release_due_at,
        DROP COLUMN IF EXISTS escrow_released_at
    `);
  }
}
