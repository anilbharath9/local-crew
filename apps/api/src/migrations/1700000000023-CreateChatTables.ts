import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatTables1700000000023 implements MigrationInterface {
  name = 'CreateChatTables1700000000023';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS chat_rooms (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        room_type VARCHAR(20) NOT NULL CHECK (room_type IN ('lead', 'booking')),
        lead_id UUID REFERENCES leads(id) ON DELETE CASCADE,
        booking_id UUID REFERENCES bookings(id) ON DELETE CASCADE,
        customer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE RESTRICT,
        status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
        disabled_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT chk_chat_rooms_scope CHECK (
          (room_type = 'lead' AND lead_id IS NOT NULL AND booking_id IS NULL)
          OR (room_type = 'booking' AND booking_id IS NOT NULL AND lead_id IS NULL)
        )
      );
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_rooms_lead
      ON chat_rooms (room_type, lead_id)
      WHERE lead_id IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_rooms_booking
      ON chat_rooms (room_type, booking_id)
      WHERE booking_id IS NOT NULL;
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_rooms_customer
      ON chat_rooms (customer_id, status);
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_rooms_partner
      ON chat_rooms (partner_id, status);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        room_id UUID NOT NULL REFERENCES chat_rooms(id) ON DELETE CASCADE,
        sender_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        sender_role VARCHAR(20) NOT NULL CHECK (sender_role IN ('customer', 'partner', 'system')),
        body_text TEXT,
        image_url TEXT,
        image_storage_key VARCHAR(512),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT chk_chat_messages_content CHECK (
          body_text IS NOT NULL
          OR image_url IS NOT NULL
          OR image_storage_key IS NOT NULL
        )
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_messages_room_created
      ON chat_messages (room_id, created_at DESC);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS chat_messages CASCADE;`);
    await queryRunner.query(`DROP TABLE IF EXISTS chat_rooms CASCADE;`);
  }
}