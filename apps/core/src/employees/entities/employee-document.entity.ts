import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { Employee } from './employee.entity';

export type EmployeeDocumentType = 'contract' | 'id_card' | 'certificate' | 'other';

@Entity('employee_documents')
@Index('idx_employee_documents_employee', ['employeeId'])
@Index('idx_employee_documents_expiry', ['expiryDate'])
export class EmployeeDocument {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'employee_id', type: 'uuid' })
    employeeId: string;

    @ManyToOne(() => Employee, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'employee_id' })
    employee: Employee;

    @Column({ type: 'varchar', length: 150 })
    title: string;

    @Column({ name: 'doc_type', type: 'varchar', length: 30, default: 'other' })
    docType: EmployeeDocumentType;

    @Column({ name: 'file_name', type: 'varchar', length: 255 })
    fileName: string;

    @Column({ name: 'mime_type', type: 'varchar', length: 100 })
    mimeType: string;

    @Column({ name: 'file_size', type: 'int' })
    fileSize: number;

    @Column({ name: 'storage_path', type: 'text' })
    storagePath: string;

    @Column({ name: 'expiry_date', type: 'date', nullable: true })
    expiryDate: string | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @Column({ name: 'uploaded_by', type: 'uuid', nullable: true })
    uploadedBy: string | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;
}
