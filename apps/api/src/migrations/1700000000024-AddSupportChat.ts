import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * In-app customer/partner support chat (Task 77, Req 42).
 */
export class AddSupportChat1700000000024 implements MigrationInterface {
  name = 'AddSupportChat1700000000024';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ALTER COLUMN customer_id DROP NOT NULL,
        ALTER COLUMN partner_id DROP NOT NULL;
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD COLUMN IF NOT EXISTS requester_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
        ADD COLUMN IF NOT EXISTS assigned_agent_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS queue_status VARCHAR(20),
        ADD COLUMN IF NOT EXISTS case_subject TEXT;
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms DROP CONSTRAINT IF EXISTS chat_rooms_room_type_check;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD CONSTRAINT chat_rooms_room_type_check
          CHECK (room_type IN ('lead', 'booking', 'support'));
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms DROP CONSTRAINT IF EXISTS chk_chat_rooms_scope;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD CONSTRAINT chk_chat_rooms_scope CHECK (
          (room_type = 'lead' AND lead_id IS NOT NULL AND booking_id IS NULL)
          OR (room_type = 'booking' AND booking_id IS NOT NULL AND lead_id IS NULL)
          OR (
            room_type = 'support'
            AND requester_user_id IS NOT NULL
            AND lead_id IS NULL
            AND booking_id IS NULL
          )
        );
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms
        DROP CONSTRAINT IF EXISTS chk_chat_rooms_queue_status;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD CONSTRAINT chk_chat_rooms_queue_status
          CHECK (queue_status IS NULL OR queue_status IN ('queued', 'assigned', 'resolved'));
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_rooms_support_queue
      ON chat_rooms (queue_status)
      WHERE room_type = 'support';
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS idx_chat_rooms_requester
      ON chat_rooms (requester_user_id)
      WHERE room_type = 'support';
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_chat_rooms_support_active_requester
      ON chat_rooms (requester_user_id)
      WHERE room_type = 'support' AND status = 'active';
    `);

    await queryRunner.query(`
      ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_role_check;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_messages
        ADD CONSTRAINT chat_messages_sender_role_check
          CHECK (sender_role IN ('customer', 'partner', 'system', 'support'));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS uq_chat_rooms_support_active_requester;
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_chat_rooms_requester;
    `);
    await queryRunner.query(`
      DROP INDEX IF EXISTS idx_chat_rooms_support_queue;
    `);

    await queryRunner.query(`
      ALTER TABLE chat_messages DROP CONSTRAINT IF EXISTS chat_messages_sender_role_check;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_messages
        ADD CONSTRAINT chat_messages_sender_role_check
          CHECK (sender_role IN ('customer', 'partner', 'system'));
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms DROP CONSTRAINT IF EXISTS chk_chat_rooms_queue_status;
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms DROP CONSTRAINT IF EXISTS chk_chat_rooms_scope;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD CONSTRAINT chk_chat_rooms_scope CHECK (
          (room_type = 'lead' AND lead_id IS NOT NULL AND booking_id IS NULL)
          OR (room_type = 'booking' AND booking_id IS NOT NULL AND lead_id IS NULL)
        );
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms DROP CONSTRAINT IF EXISTS chat_rooms_room_type_check;
    `);
    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ADD CONSTRAINT chat_rooms_room_type_check
          CHECK (room_type IN ('lead', 'booking'));
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms
        DROP COLUMN IF EXISTS case_subject,
        DROP COLUMN IF EXISTS queue_status,
        DROP COLUMN IF EXISTS assigned_agent_user_id,
        DROP COLUMN IF EXISTS requester_user_id;
    `);

    await queryRunner.query(`
      ALTER TABLE chat_rooms
        ALTER COLUMN customer_id SET NOT NULL,
        ALTER COLUMN partner_id SET NOT NULL;
    `);
  }
}