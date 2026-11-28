import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { ServiceCategory } from '../../catalog/entities/service-category.entity';
import { Staff } from './staff.entity';

@Entity('staff_skills')
export class StaffSkill {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index('idx_staff_skills_staff_id')
  @Column({ name: 'staff_id', type: 'uuid' })
  staffId!: string;

  @ManyToOne(() => Staff, (staff) => staff.skills, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staff_id' })
  staff!: Staff;

  @Column({ name: 'category_id', type: 'uuid' })
  categoryId!: string;

  @ManyToOne(() => ServiceCategory, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'category_id' })
  category!: ServiceCategory;

  /** Free-form skill tags for matching (Req 11.3, 19.1). */
  @Column({ name: 'skill_tags', type: 'text', array: true, default: () => "'{}'" })
  skillTags!: string[];

  /** Vehicle types a driver/staff member is permitted to operate. */
  @Column({
    name: 'permitted_vehicle_types',
    type: 'text',
    array: true,
    default: () => "'{}'",
  })
  permittedVehicleTypes!: string[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
