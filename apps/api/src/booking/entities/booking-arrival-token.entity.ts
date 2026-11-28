import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Booking } from './booking.entity';

@Entity('booking_arrival_tokens')
@Unique(['bookingId'])
@Index('idx_arrival_tokens_booking', ['bookingId'])
@Index('idx_arrival_tokens_expires', ['expiresAt'])
export class BookingArrivalToken {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @ManyToOne(() => Booking, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'booking_id' })
  booking!: Booking;

  @Column({ name: 'token_hash', type: 'varchar', length: 255 })
  tokenHash!: string;

  /** SHA-256 of the shareable 3-digit arrival code (verbal / booked-for-someone flow). */
  @Column({ name: 'code_hash', type: 'varchar', length: 255, nullable: true })
  codeHash?: string | null;

  @CreateDateColumn({ name: 'generated_at', type: 'timestamptz' })
  generatedAt!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt?: Date | null;
}
