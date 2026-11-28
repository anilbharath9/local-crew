import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  OneToMany,
} from 'typeorm';
import { User } from './user.entity';
import { Session } from './session.entity';

@Entity('devices')
@Unique(['userId', 'deviceFingerprint'])
export class Device {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @ManyToOne(() => User, (user) => user.devices, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ name: 'device_fingerprint', type: 'varchar', length: 255 })
  deviceFingerprint!: string;

  @Column({ type: 'varchar', length: 20 })
  platform!: 'android' | 'ios' | 'web';

  @Column({ name: 'push_token', type: 'text', nullable: true })
  pushToken?: string | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  lastSeenAt!: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @OneToMany(() => Session, (session) => session.device)
  sessions?: Session[];
}
