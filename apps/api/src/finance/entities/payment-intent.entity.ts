import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type PaymentIntentStatus =
  | 'created'
  | 'authorized'
  | 'captured'
  | 'failed'
  | 'refunded';

export type PaymentGatewayName = 'razorpay' | 'juspay' | 'stub';

/** Req 20.2 / 40.5 — never confuse offline cash with gateway confirmation. */
export type PaymentConfirmationLabel =
  | 'payment_confirmed_by_gateway'
  | 'declared_paid';

export type PaymentMethodKind =
  | 'gateway'
  | 'cash'
  | 'upi_offline'
  | 'card_offline';

@Entity('payment_intents')
export class PaymentIntent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_payment_intents_booking_id')
  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'amount_paise', type: 'bigint' })
  amountPaise!: string;

  @Column({ type: 'varchar', length: 3, default: 'INR' })
  currency!: string;

  @Column({ type: 'varchar', length: 30 })
  gateway!: PaymentGatewayName;

  @Index('idx_payment_intents_gateway_order_id')
  @Column({ name: 'gateway_order_id', type: 'varchar', length: 255, nullable: true })
  gatewayOrderId?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'created' })
  status!: PaymentIntentStatus;

  /** Regulated escrow flag (Req 40.4) — set on CONFIRMED when in-app payments enabled. */
  @Column({ name: 'escrow_held', type: 'boolean', default: false })
  escrowHeld!: boolean;

  /** Auto-release deadline after SERVICE_MARKED_COMPLETE (dispute window). */
  @Column({ name: 'escrow_release_due_at', type: 'timestamptz', nullable: true })
  escrowReleaseDueAt?: Date | null;

  /** When escrow was released to partner (customer confirm or auto-release). */
  @Column({ name: 'escrow_released_at', type: 'timestamptz', nullable: true })
  escrowReleasedAt?: Date | null;

  /**
   * Gateway path sets `payment_confirmed_by_gateway`.
   * Cash/offline (Task 55) sets `declared_paid` only — never gateway-confirmed.
   */
  @Column({ name: 'confirmation_label', type: 'varchar', length: 40, nullable: true })
  confirmationLabel?: PaymentConfirmationLabel | null;

  @Column({ name: 'payment_method', type: 'varchar', length: 30, nullable: true })
  paymentMethod?: PaymentMethodKind | null;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 255, nullable: true, unique: true })
  idempotencyKey?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
