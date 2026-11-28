import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddArrivalCodeHashColumn1700000000022 implements MigrationInterface {
  name = 'AddArrivalCodeHashColumn1700000000022';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE booking_arrival_tokens
      ADD COLUMN IF NOT EXISTS code_hash VARCHAR(255);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE booking_arrival_tokens
      DROP COLUMN IF EXISTS code_hash;
    `);
  }
}
