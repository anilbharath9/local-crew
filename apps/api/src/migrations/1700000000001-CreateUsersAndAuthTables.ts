import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersAndAuthTables1700000000001 implements MigrationInterface {
  name = 'CreateUsersAndAuthTables1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. users table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        phone_e164 VARCHAR(15) UNIQUE NOT NULL,
        email VARCHAR(255),
        full_name VARCHAR(255),
        role VARCHAR(20) NOT NULL DEFAULT 'customer',
        status VARCHAR(20) NOT NULL DEFAULT 'active',
        locale VARCHAR(10) DEFAULT 'en',
        timezone VARCHAR(50) DEFAULT 'Asia/Kolkata',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 2. user_profiles table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS user_profiles (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        display_name VARCHAR(255),
        avatar_url TEXT,
        date_of_birth DATE,
        gender VARCHAR(20),
        preferences JSONB DEFAULT '{}',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // 3. devices table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS devices (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        device_fingerprint VARCHAR(255) NOT NULL,
        platform VARCHAR(20) NOT NULL,
        push_token TEXT,
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE(user_id, device_fingerprint)
      );
    `);

    // 4. sessions table
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        device_id UUID REFERENCES devices(id),
        refresh_token_hash VARCHAR(255) NOT NULL,
        ip_address INET,
        user_agent TEXT,
        mfa_verified BOOLEAN DEFAULT false,
        expires_at TIMESTAMPTZ NOT NULL,
        revoked_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `);

    // Indexes
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_sessions_refresh_token_hash ON sessions(refresh_token_hash);`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_devices_user_id ON devices(user_id);`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS sessions CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS devices CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_profiles CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS users CASCADE;`);
  }
}
