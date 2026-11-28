import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type ActivityEntityType = 'lead' | 'booking' | 'verification' | 'callback' | 'review';
export type ActivityActorType = 'customer' | 'partner' | 'admin' | 'system';

@Entity('activity_events')
@Index('idx_activity_events_entity', ['entityType', 'entityId', 'createdAt'])
export class ActivityEvent {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 30 })
  entityType!: ActivityEntityType;

  @Column({ name: 'entity_id', type: 'uuid' })
  entityId!: string;

  @Column({ name: 'actor_id', type: 'uuid', nullable: true })
  actorId?: string | null;

  @Column({ name: 'actor_type', type: 'varchar', length: 10 })
  actorType!: ActivityActorType;

  @Column({ name: 'from_state', type: 'varchar', length: 30, nullable: true })
  fromState?: string | null;

  @Column({ name: 'to_state', type: 'varchar', length: 30 })
  toState!: string;

  @Column({ type: 'text', nullable: true })
  reason?: string | null;

  @Column({ type: 'varchar', length: 20 })
  source!: string;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 255, nullable: true })
  idempotencyKey?: string | null;

  @Column({ name: 'correlation_id', type: 'uuid' })
  correlationId!: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  metadata!: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
