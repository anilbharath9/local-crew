import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';
import { Booking } from '../../booking/entities/booking.entity';

export type ResourceType = 'staff' | 'vehicle' | 'equipment';

export type ReservationStatus = 'held' | 'confirmed' | 'released' | 'expired';

/**
 * Prevents overbooking via transactional locks (Req 11.1).
 * Held rows auto-expire via background job (Task 43 / Req 11.2).
 */
@Entity('resource_reservations')
@Index('idx_reservations_resource', ['resourceType', 'resourceId', 'startTime', 'endTime'])
export class ResourceReservation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId?: string | null;

  @ManyToOne(() => Booking, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'booking_id' })
  booking?: Booking | null;

  @Column({ name: 'resource_type', type: 'varchar', length: 20 })
  resourceType!: ResourceType;

  @Column({ name: 'resource_id', type: 'uuid' })
  resourceId!: string;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  @Column({ name: 'start_time', type: 'timestamptz' })
  startTime!: Date;

  @Column({ name: 'end_time', type: 'timestamptz' })
  endTime!: Date;

  @Column({ type: 'varchar', length: 20, default: 'held' })
  status!: ReservationStatus;

  /** TTL for held status; null once confirmed (Req 11.2). */
  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
