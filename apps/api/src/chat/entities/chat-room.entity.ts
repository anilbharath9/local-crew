import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  BeforeUpdate,
  Index,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Partner } from '../../partner/entities/partner.entity';
import { Lead } from '../../lead/entities/lead.entity';
import { Booking } from '../../booking/entities/booking.entity';
import { ChatMessage } from './chat-message.entity';
import type { ChatRoomStatus, ChatRoomType, SupportQueueStatus } from '../chat.constants';

@Entity('chat_rooms')
@Index('uq_chat_rooms_lead', ['roomType', 'leadId'], {
  unique: true,
  where: '"lead_id" IS NOT NULL',
})
@Index('uq_chat_rooms_booking', ['roomType', 'bookingId'], {
  unique: true,
  where: '"booking_id" IS NOT NULL',
})
@Index('uq_chat_rooms_support_active_requester', ['requesterUserId'], {
  unique: true,
  where: `"room_type" = 'support' AND status = 'active'`,
})
export class ChatRoom {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'room_type', type: 'varchar', length: 20 })
  roomType!: ChatRoomType;

  @Column({ name: 'lead_id', type: 'uuid', nullable: true })
  leadId?: string | null;

  @ManyToOne(() => Lead, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'lead_id' })
  lead?: Lead | null;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId?: string | null;

  @ManyToOne(() => Booking, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking?: Booking | null;

  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer?: User | null;

  @Column({ name: 'partner_id', type: 'uuid', nullable: true })
  partnerId?: string | null;

  @ManyToOne(() => Partner, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner?: Partner | null;

  @Column({ name: 'requester_user_id', type: 'uuid', nullable: true })
  requesterUserId?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'requester_user_id' })
  requesterUser?: User | null;

  @Column({ name: 'assigned_agent_user_id', type: 'uuid', nullable: true })
  assignedAgentUserId?: string | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_agent_user_id' })
  assignedAgentUser?: User | null;

  @Column({ name: 'queue_status', type: 'varchar', length: 20, nullable: true })
  queueStatus?: SupportQueueStatus | null;

  @Column({ name: 'case_subject', type: 'text', nullable: true })
  caseSubject?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: ChatRoomStatus;

  @Column({ name: 'disabled_at', type: 'timestamptz', nullable: true })
  disabledAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => ChatMessage, (message) => message.room)
  messages?: ChatMessage[];

  @BeforeUpdate()
  touchUpdatedAt() {
    this.updatedAt = new Date();
  }
}