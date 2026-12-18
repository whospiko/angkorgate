import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomUUID } from 'node:crypto';
import { EmployeeDocument } from '../entities/employee-document.entity';
import { Employee } from '../entities/employee.entity';
import { UploadEmployeeDocumentDto } from '../dto/employee-document.dto';
import { AuditService } from '../../audit/services/audit.service';

export const ALLOWED_DOCUMENT_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
] as const;

export const MAX_DOCUMENT_FILE_SIZE = 10 * 1024 * 1024; // 10MB

export interface UploadedDocumentFile {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
}

export interface ExpiringDocumentItem {
    id: string;
    employeeId: string;
    employeeName: string | null;
    employeeCode: string | null;
    title: string;
    docType: EmployeeDocument['docType'];
    fileName: string;
    mimeType: string;
    fileSize: number;
    expiryDate: string;
    daysRemaining: number;
    isExpired: boolean;
    notes: string | null;
    createdAt: Date;
}

const MIME_EXTENSION_MAP: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
};

@Injectable()
export class EmployeeDocumentsService {
    private readonly storageRoot: string;

    constructor(
        @InjectRepository(EmployeeDocument)
        private readonly docRepo: Repository<EmployeeDocument>,
        @InjectRepository(Employee)
        private readonly employeeRepo: Repository<Employee>,
        private readonly audit: AuditService,
    ) {
        this.storageRoot = path.resolve(
            process.env.EMPLOYEE_DOCS_DIR ||
                path.join(process.cwd(), 'uploads', 'employee-documents'),
        );
    }

    private resolveSafeStoragePath(storagePath: string): string {
        const resolved = path.resolve(this.storageRoot, storagePath);
        if (
            resolved !== this.storageRoot &&
            !resolved.startsWith(this.storageRoot + path.sep)
        ) {
            throw new BadRequestException('Invalid document storage path');
        }
        return resolved;
    }

    private async ensureEmployeeExists(employeeId: string): Promise<Employee> {
        const employee = await this.employeeRepo.findOne({
            where: { id: employeeId },
        });
        if (!employee) {
            throw new NotFoundException(`Employee ${employeeId} not found`);
        }
        return employee;
    }

    async listForEmployee(employeeId: string): Promise<EmployeeDocument[]> {
        await this.ensureEmployeeExists(employeeId);
        return this.docRepo.find({
            where: { employeeId },
            order: { createdAt: 'DESC' },
        });
    }

    async getExpiringDocuments(days = 30): Promise<ExpiringDocumentItem[]> {
        const safeDays =
            Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 365) : 30;

        const now = new Date();
        const todayStr = now.toISOString().slice(0, 10);
        const cutoffDate = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + safeDays),
        );
        const cutoffStr = cutoffDate.toISOString().slice(0, 10);

        const docs = await this.docRepo.find({
            where: { expiryDate: LessThanOrEqual(cutoffStr) },
            relations: { employee: true },
            order: { expiryDate: 'ASC' },
        });

        const todayMs = Date.parse(`${todayStr}T00:00:00Z`);

        return docs
            .filter((d): d is EmployeeDocument & { expiryDate: string } => {
                return Boolean(d.expiryDate && d.expiryDate <= cutoffStr);
            })
            .map((d) => {
                const expMs = Date.parse(`${d.expiryDate}T00:00:00Z`);
                const daysRemaining = Math.round((expMs - todayMs) / 86_400_000);
                return {
                    id: d.id,
                    employeeId: d.employeeId,
                    employeeName: d.employee?.fullName ?? null,
                    employeeCode: d.employee?.employeeCode ?? null,
                    title: d.title,
                    docType: d.docType,
                    fileName: d.fileName,
                    mimeType: d.mimeType,
                    fileSize: d.fileSize,
                    expiryDate: d.expiryDate,
                    daysRemaining,
                    isExpired: daysRemaining < 0,
                    notes: d.notes,
                    createdAt: d.createdAt,
                };
            });
    }

    async uploadDocument(
        employeeId: string,
        file: UploadedDocumentFile | undefined,
        dto: UploadEmployeeDocumentDto,
        actorId?: string,
    ): Promise<EmployeeDocument> {
        await this.ensureEmployeeExists(employeeId);

        if (!file || !file.buffer) {
            throw new BadRequestException('Document file is required');
        }
        if (
            !ALLOWED_DOCUMENT_MIME_TYPES.includes(
                file.mimetype as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number],
            )
        ) {
            throw new BadRequestException(
                'Unsupported file type. Allowed types: JPEG, PNG, WEBP, PDF',
            );
        }
        if (file.size > MAX_DOCUMENT_FILE_SIZE) {
            throw new BadRequestException('File size exceeds maximum limit of 10MB');
        }

        const ext = MIME_EXTENSION_MAP[file.mimetype] || '';
        const safeDiskName = `${randomUUID()}${ext}`;
        const relativeStoragePath = path.join(employeeId, safeDiskName);
        const fullPath = this.resolveSafeStoragePath(relativeStoragePath);

        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, file.buffer);

        const originalName = path.basename(file.originalname || `document${ext}`).slice(0, 255);

        const saved = await this.docRepo.save(
            this.docRepo.create({
                employeeId,
                title: dto.title.trim(),
                docType: dto.docType,
                fileName: originalName,
                mimeType: file.mimetype,
                fileSize: file.size,
                storagePath: relativeStoragePath,
                expiryDate: dto.expiryDate?.trim() || null,
                notes: dto.notes?.trim() || null,
                uploadedBy: actorId ?? null,
            }),
        );

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.document.upload',
            entity: 'employee_document',
            entityId: saved.id,
            newValue: {
                employeeId,
                title: saved.title,
                docType: saved.docType,
                fileName: saved.fileName,
                mimeType: saved.mimeType,
                fileSize: saved.fileSize,
                expiryDate: saved.expiryDate,
            },
        });

        return saved;
    }

    async getDocumentFile(
        employeeId: string,
        docId: string,
    ): Promise<{ document: EmployeeDocument; buffer: Buffer }> {
        const doc = await this.docRepo.findOne({
            where: { id: docId, employeeId },
        });
        if (!doc) {
            throw new NotFoundException(`Document ${docId} not found for employee ${employeeId}`);
        }

        const fullPath = this.resolveSafeStoragePath(doc.storagePath);
        try {
            const buffer = await fs.readFile(fullPath);
            return { document: doc, buffer };
        } catch {
            throw new NotFoundException(`Document file for ${docId} is missing from storage`);
        }
    }

    async removeDocument(
        employeeId: string,
        docId: string,
        actorId?: string,
    ): Promise<{ deleted: true; id: string }> {
        const doc = await this.docRepo.findOne({
            where: { id: docId, employeeId },
        });
        if (!doc) {
            throw new NotFoundException(`Document ${docId} not found for employee ${employeeId}`);
        }

        const fullPath = this.resolveSafeStoragePath(doc.storagePath);
        try {
            await fs.unlink(fullPath);
        } catch {
            // File may already be missing on disk; proceed with metadata removal
        }

        await this.docRepo.delete({ id: doc.id });

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.document.delete',
            entity: 'employee_document',
            entityId: doc.id,
            oldValue: {
                employeeId,
                title: doc.title,
                docType: doc.docType,
                fileName: doc.fileName,
            },
        });

        return { deleted: true, id: doc.id };
    }
}
