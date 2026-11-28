import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  OneToMany,
  BeforeUpdate,
} from 'typeorm';
import { UserProfile } from './user-profile.entity';
import { Device } from './device.entity';
import { Session } from './session.entity';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'phone_e164', type: 'varchar', length: 15, unique: true })
  phoneE164!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email?: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 255, nullable: true })
  fullName?: string | null;

  @Column({ type: 'varchar', length: 20, default: 'customer' })
  role!: 'customer' | 'partner' | 'admin';

  @Column({ type: 'varchar', length: 20, default: 'active' })
  status!: string;

  @Column({ type: 'varchar', length: 10, default: 'en', nullable: true })
  locale?: string | null;

  @Column({ type: 'varchar', length: 50, default: 'Asia/Kolkata', nullable: true })
  timezone?: string | null;

  /** Unique customer referral code (Req 41.2). */
  @Column({ name: 'referral_code', type: 'varchar', length: 20, nullable: true, unique: true })
  referralCode?: string | null;

  /** User who referred this customer (set once via claim). */
  @Column({ name: 'referred_by_user_id', type: 'uuid', nullable: true })
  referredByUserId?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToOne(() => UserProfile, (profile) => profile.user)
  profile?: UserProfile;

  @OneToMany(() => Device, (device) => device.user)
  devices?: Device[];

  @OneToMany(() => Session, (session) => session.user)
  sessions?: Session[];

  @BeforeUpdate()
  updateTimestamp() {
    this.updatedAt = new Date();
  }
}
