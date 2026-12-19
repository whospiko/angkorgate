import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    DeleteDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { EmployeePosition } from './employee-position.entity';
import { WorkSchedule } from './work-schedule.entity';

export type EmploymentStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR' | 'INTERN';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

@Entity('employees')
@Index('idx_employees_status', ['employmentStatus'])
@Index('idx_employees_manager', ['managerId'])
@Index('idx_employees_app_code', ['appCode'])
@Index('idx_employees_tenant_id', ['tenantId'])
export class Employee {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid', unique: true, nullable: true })
    userId: string | null;

    @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'user_id' })
    user: User | null;

    @Column({ name: 'app_code', type: 'varchar', length: 50, nullable: true })
    appCode: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @Column({ name: 'manager_id', type: 'uuid', nullable: true })
    managerId: string | null;

    @ManyToOne(() => Employee, (e) => e.directReports, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'manager_id' })
    manager: Employee | null;

    @OneToMany(() => Employee, (e) => e.manager)
    directReports: Employee[];

    @Column({ name: 'employee_code', type: 'varchar', length: 30, unique: true })
    employeeCode: string;

    @Column({ name: 'full_name', type: 'varchar', length: 150 })
    fullName: string;

    @Column({ type: 'varchar', length: 10, nullable: true })
    gender: Gender | null;

    @Column({ name: 'date_of_birth', type: 'date', nullable: true })
    dateOfBirth: string | null;

    @Column({ name: 'national_id', type: 'varchar', length: 50, nullable: true })
    nationalId: string | null;

    @Column({ type: 'varchar', length: 20, nullable: true })
    phone: string | null;

    @Column({ type: 'text', nullable: true })
    address: string | null;

    @Column({ name: 'avatar_url', type: 'text', nullable: true })
    avatarUrl: string | null;

    @Column({ name: 'hire_date', type: 'date', nullable: true })
    hireDate: string | null;

    @Column({ name: 'termination_date', type: 'date', nullable: true })
    terminationDate: string | null;

    @Column({
        name: 'employment_type',
        type: 'varchar',
        length: 20,
        default: 'FULL_TIME',
    })
    employmentType: EmploymentType;

    @Column({
        name: 'employment_status',
        type: 'varchar',
        length: 20,
        default: 'ACTIVE',
    })
    employmentStatus: EmploymentStatus;

    @Column({ name: 'annual_leave_quota', type: 'int', default: 18 })
    annualLeaveQuota: number;

    @Column({ name: 'sick_leave_quota', type: 'int', default: 10 })
    sickLeaveQuota: number;

    @Column({ name: 'used_annual_days', type: 'int', default: 0 })
    usedAnnualDays: number;

    @Column({ name: 'used_sick_days', type: 'int', default: 0 })
    usedSickDays: number;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;

    @DeleteDateColumn({ name: 'deleted_at', type: colTimestamptz(), nullable: true })
    deletedAt: Date | null;

    @OneToMany(() => EmployeePosition, (p) => p.employee)
    positions: EmployeePosition[];

    @OneToMany(() => WorkSchedule, (s) => s.employee)
    schedules: WorkSchedule[];
}
