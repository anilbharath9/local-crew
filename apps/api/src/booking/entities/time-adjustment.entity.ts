import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { WorkSession } from './work-session.entity';

@Entity('time_adjustments')
export class TimeAdjustment {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'work_session_id', type: 'uuid' })
  workSessionId!: string;

  @ManyToOne(() => WorkSession, (ws) => ws.timeAdjustments, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_session_id' })
  workSession!: WorkSession;

  @Column({ name: 'adjusted_by', type: 'uuid' })
  adjustedBy!: string;

  @Column({ name: 'old_duration_seconds', type: 'int' })
  oldDurationSeconds!: number;

  @Column({ name: 'new_duration_seconds', type: 'int' })
  newDurationSeconds!: number;

  @Column({ type: 'text' })
  reason!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
