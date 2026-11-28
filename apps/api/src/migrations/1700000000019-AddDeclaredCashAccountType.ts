import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Allow platform clearing accounts for self-reported cash/offline collections (Task 55).
 */
export class AddDeclaredCashAccountType1700000000019 implements MigrationInterface {
  name = 'AddDeclaredCashAccountType1700000000019';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ledger_accounts
        DROP CONSTRAINT IF EXISTS chk_ledger_accounts_account_type
    `);
    await queryRunner.query(`
      ALTER TABLE ledger_accounts
        ADD CONSTRAINT chk_ledger_accounts_account_type
          CHECK (account_type IN (
            'wallet',
            'earnings',
            'platform_fee',
            'tax',
            'refund',
            'escrow',
            'declared_cash'
          ))
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE ledger_accounts
        DROP CONSTRAINT IF EXISTS chk_ledger_accounts_account_type
    `);
    await queryRunner.query(`
      ALTER TABLE ledger_accounts
        ADD CONSTRAINT chk_ledger_accounts_account_type
          CHECK (account_type IN (
            'wallet',
            'earnings',
            'platform_fee',
            'tax',
            'refund',
            'escrow'
          ))
    `);
  }
}
