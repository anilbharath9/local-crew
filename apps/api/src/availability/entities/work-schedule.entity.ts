import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type WorkScheduleOwnerType = 'partner' | 'staff';

/**
 * Weekly or one-off work windows for partners or staff (Req 11.4, 19.1).
 * Polymorphic owner via owner_type + owner_id (no FK; matches design DDL).
 */
@Entity('work_schedules')
@Index('idx_work_schedules_owner', ['ownerType', 'ownerId'])
export class WorkSchedule {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'owner_type', type: 'varchar', length: 10 })
  ownerType!: WorkScheduleOwnerType;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  /** 0–6 (Sun–Sat); null for one-off dated windows. */
  @Column({ name: 'day_of_week', type: 'smallint', nullable: true })
  dayOfWeek?: number | null;

  @Column({ name: 'start_time', type: 'time', nullable: true })
  startTime?: string | null;

  @Column({ name: 'end_time', type: 'time', nullable: true })
  endTime?: string | null;

  @Column({ name: 'is_available', type: 'boolean', default: true })
  isAvailable!: boolean;

  @Column({ name: 'effective_from', type: 'date' })
  effectiveFrom!: string;

  @Column({ name: 'effective_to', type: 'date', nullable: true })
  effectiveTo?: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
