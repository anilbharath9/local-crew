import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { BookingState } from '@localcrew/shared-types';
import { ActivityActorType } from '../../common/entities/activity-event.entity';
import { Booking } from './booking.entity';

@Entity('booking_status_events')
export class BookingStatusEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @ManyToOne(() => Booking, (booking) => booking.statusEvents, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking!: Booking;

  @Column({ name: 'from_state', type: 'varchar', length: 30, nullable: true })
  fromState?: BookingState | null;

  @Column({ name: 'to_state', type: 'varchar', length: 30 })
  toState!: BookingState;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId?: string | null;

  @Column({ name: 'actor_type', type: 'varchar', length: 10, nullable: true })
  actorType?: ActivityActorType | null;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ type: 'varchar', length: 20 })
  source!: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 255, nullable: true })
  idempotencyKey?: string | null;

  @Column({ name: 'correlation_id', type: 'uuid', nullable: true })
  correlationId?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
