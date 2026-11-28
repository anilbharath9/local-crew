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
import { BookingState } from '@localcrew/shared-types';
import { User } from '../../auth/entities/user.entity';
import { Partner } from '../../partner/entities/partner.entity';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';
import { Lead } from '../../lead/entities/lead.entity';
import { BookingAssignment } from './booking-assignment.entity';
import { BookingStatusEvent } from './booking-status-event.entity';
import { WorkSession } from './work-session.entity';

@Entity('bookings')
export class Booking {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'customer_id' })
  customer!: User;

  @Column({ name: 'partner_id', type: 'uuid' })
  partnerId!: string;

  @ManyToOne(() => Partner, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'partner_id' })
  partner!: Partner;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ name: 'lead_id', type: 'uuid', nullable: true })
  leadId?: string | null;

  @ManyToOne(() => Lead, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'lead_id' })
  lead?: Lead | null;

  @Column({ type: 'varchar', length: 30, default: 'REQUESTED' })
  status!: BookingState;

  @Column({ name: 'agreed_rate_paise', type: 'bigint' })
  agreedRatePaise!: string;

  @Column({ name: 'agreed_terms', type: 'jsonb' })
  agreedTerms!: Record<string, unknown>;

  @Column({ name: 'customer_snapshot', type: 'jsonb' })
  customerSnapshot!: Record<string, unknown>;

  @Column({ name: 'partner_snapshot', type: 'jsonb' })
  partnerSnapshot!: Record<string, unknown>;

  @Column({ name: 'catalog_version', type: 'int' })
  catalogVersion!: number;

  @Column({ name: 'scheduled_start', type: 'timestamptz', nullable: true })
  scheduledStart?: Date | null;

  @Column({ name: 'scheduled_end', type: 'timestamptz', nullable: true })
  scheduledEnd?: Date | null;

  @Column({ name: 'actual_start', type: 'timestamptz', nullable: true })
  actualStart?: Date | null;

  @Column({ name: 'actual_end', type: 'timestamptz', nullable: true })
  actualEnd?: Date | null;

  @Column({
    name: 'completion_proof_urls',
    type: 'text',
    array: true,
    default: () => "'{}'::text[]",
  })
  completionProofUrls!: string[];

  @Index('uq_bookings_idempotency_key', { unique: true })
  @Column({ name: 'idempotency_key', type: 'varchar', length: 255, nullable: true, unique: true })
  idempotencyKey?: string | null;

  @Column({ name: 'correlation_id', type: 'uuid', default: () => 'gen_random_uuid()' })
  correlationId!: string;

  @Column({ name: 'surge_multiplier', type: 'decimal', precision: 4, scale: 2, default: '1.00' })
  surgeMultiplier!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => BookingAssignment, (assignment) => assignment.booking)
  assignments?: BookingAssignment[];

  @OneToMany(() => BookingStatusEvent, (event) => event.booking)
  statusEvents?: BookingStatusEvent[];

  @OneToMany(() => WorkSession, (session) => session.booking)
  workSessions?: WorkSession[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
