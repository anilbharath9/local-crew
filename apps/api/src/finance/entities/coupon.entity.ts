import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type CouponDiscountType = 'percent' | 'fixed_paise';

@Entity('coupons')
export class Coupon {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_coupons_code', { unique: true })
  @Column({ type: 'varchar', length: 40 })
  code!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'discount_type', type: 'varchar', length: 20 })
  discountType!: CouponDiscountType;

  /** Percent basis points (e.g. 1000 = 10%) or fixed paise depending on discountType. */
  @Column({ name: 'discount_value', type: 'bigint' })
  discountValue!: string;

  @Column({ name: 'min_checkout_paise', type: 'bigint', default: '0' })
  minCheckoutPaise!: string;

  @Column({ name: 'max_discount_paise', type: 'bigint', nullable: true })
  maxDiscountPaise?: string | null;

  @Column({ name: 'max_redemptions', type: 'int', nullable: true })
  maxRedemptions?: number | null;

  @Column({ name: 'redemption_count', type: 'int', default: 0 })
  redemptionCount!: number;

  @Column({ name: 'per_customer_limit', type: 'int', default: 1 })
  perCustomerLimit!: number;

  @Column({ type: 'boolean', default: true })
  active!: boolean;

  @Column({ name: 'starts_at', type: 'timestamptz', nullable: true })
  startsAt?: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz', nullable: true })
  expiresAt?: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
