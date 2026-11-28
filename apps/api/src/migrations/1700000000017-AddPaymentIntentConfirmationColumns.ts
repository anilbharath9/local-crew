import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Task 52/55: distinguish gateway-confirmed vs partner-declared (cash/offline) payments.
 */
export class AddPaymentIntentConfirmationColumns1700000000017
  implements MigrationInterface
{
  name = 'AddPaymentIntentConfirmationColumns1700000000017';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE payment_intents
        ADD COLUMN IF NOT EXISTS confirmation_label VARCHAR(40),
        ADD COLUMN IF NOT EXISTS payment_method VARCHAR(30)
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_payment_intents_gateway_order_id
        ON payment_intents (gateway_order_id)
      WHERE gateway_order_id IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_payment_intents_gateway_order_id`);
    await queryRunner.query(`
      ALTER TABLE payment_intents
        DROP COLUMN IF EXISTS confirmation_label,
        DROP COLUMN IF EXISTS payment_method
    `);
  }
}
