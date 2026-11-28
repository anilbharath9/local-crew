import {
  Entity,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Key/value platform configuration (JSONB values).
 * Task 94: `platform_incidents` drives the Admin Command Center alert banner.
 */
@Entity('platform_config')
export class PlatformConfig {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  key!: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  value!: unknown;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

export type PlatformIncident = {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  message: string;
  active: boolean;
};
