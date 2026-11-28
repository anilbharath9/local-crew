import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('referral_rewards')
export class ReferralReward {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('uq_referral_rewards_referee', { unique: true })
  @Column({ name: 'referee_user_id', type: 'uuid' })
  refereeUserId!: string;

  @Column({ name: 'referrer_user_id', type: 'uuid' })
  referrerUserId!: string;

  @Column({ name: 'booking_id', type: 'uuid' })
  bookingId!: string;

  @Column({ name: 'referrer_credit_paise', type: 'bigint' })
  referrerCreditPaise!: string;

  @Column({ name: 'referee_credit_paise', type: 'bigint' })
  refereeCreditPaise!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
