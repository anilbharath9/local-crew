import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('coupon_redemptions')
export class CouponRedemption {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_coupon_redemptions_coupon')
  @Column({ name: 'coupon_id', type: 'uuid' })
  couponId!: string;

  @Index('idx_coupon_redemptions_customer')
  @Column({ name: 'customer_id', type: 'uuid' })
  customerId!: string;

  @Column({ name: 'booking_id', type: 'uuid', nullable: true })
  bookingId?: string | null;

  @Column({ name: 'checkout_amount_paise', type: 'bigint' })
  checkoutAmountPaise!: string;

  @Column({ name: 'discount_paise', type: 'bigint' })
  discountPaise!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
