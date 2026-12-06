import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { EmployeeDocumentsService } from './employee-documents.service';
import { EmployeeDocument } from '../entities/employee-document.entity';
import { Employee } from '../entities/employee.entity';
import { AuditService } from '../../audit/services/audit.service';
import { createMockRepository } from '../../../test/mocks/repository.mock';

describe('EmployeeDocumentsService', () => {
    let service: EmployeeDocumentsService;
    let docRepo: ReturnType<typeof createMockRepository>;
    let employeeRepo: ReturnType<typeof createMockRepository>;
    let audit: { log: jest.Mock };
    let tmpDir: string;
    const origDocsDir = process.env.EMPLOYEE_DOCS_DIR;

    beforeEach(async () => {
        tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'emp-docs-test-'));
        process.env.EMPLOYEE_DOCS_DIR = tmpDir;

        docRepo = createMockRepository<EmployeeDocument>();
        employeeRepo = createMockRepository<Employee>();
        audit = { log: jest.fn().mockResolvedValue(undefined) };

        const module = await Test.createTestingModule({
            providers: [
                EmployeeDocumentsService,
                { provide: getRepositoryToken(EmployeeDocument), useValue: docRepo },
                { provide: getRepositoryToken(Employee), useValue: employeeRepo },
                { provide: AuditService, useValue: audit },
            ],
        }).compile();

        service = module.get(EmployeeDocumentsService);
    });

    afterEach(async () => {
        if (origDocsDir === undefined) {
            delete process.env.EMPLOYEE_DOCS_DIR;
        } else {
            process.env.EMPLOYEE_DOCS_DIR = origDocsDir;
        }
        await fs.rm(tmpDir, { recursive: true, force: true });
    });

    it('uploads a valid PDF document, persists file & metadata, and logs audit', async () => {
        employeeRepo.findOne.mockResolvedValue({ id: 'emp-1' });
        docRepo.create.mockImplementation((d) => d);
        docRepo.save.mockImplementation(async (d) => ({
            id: 'doc-1',
            createdAt: new Date('2026-01-01T00:00:00Z'),
            ...d,
        }));

        const content = Buffer.from('%PDF-1.4 test');
        const saved = await service.uploadDocument(
            'emp-1',
            {
                originalname: 'contract.pdf',
                mimetype: 'application/pdf',
                size: content.length,
                buffer: content,
            },
            {
                title: 'Employment Contract',
                docType: 'contract',
                expiryDate: '2027-01-01',
                notes: 'Signed copy',
            },
            'admin-1',
        );

        expect(saved.id).toBe('doc-1');
        expect(saved.title).toBe('Employment Contract');
        expect(saved.docType).toBe('contract');
        expect(saved.fileName).toBe('contract.pdf');
        expect(saved.mimeType).toBe('application/pdf');
        expect(saved.expiryDate).toBe('2027-01-01');
        expect(audit.log).toHaveBeenCalled();

        const diskContent = await fs.readFile(path.join(tmpDir, saved.storagePath));
        expect(diskContent.equals(content)).toBe(true);
    });

    it('rejects unsupported mime type and oversized files', async () => {
        employeeRepo.findOne.mockResolvedValue({ id: 'emp-1' });

        await expect(
            service.uploadDocument(
                'emp-1',
                {
                    originalname: 'script.sh',
                    mimetype: 'text/plain',
                    size: 10,
                    buffer: Buffer.from('echo hi'),
                },
                { title: 'Bad', docType: 'other' },
            ),
        ).rejects.toThrow(BadRequestException);

        await expect(
            service.uploadDocument(
                'emp-1',
                {
                    originalname: 'huge.pdf',
                    mimetype: 'application/pdf',
                    size: 11 * 1024 * 1024,
                    buffer: Buffer.alloc(10),
                },
                { title: 'Huge', docType: 'contract' },
            ),
        ).rejects.toThrow(BadRequestException);
    });

    it('throws NotFoundException when employee does not exist', async () => {
        employeeRepo.findOne.mockResolvedValue(null);
        await expect(service.listForEmployee('missing')).rejects.toThrow(NotFoundException);
    });

    it('returns expiring documents within N days with daysRemaining and isExpired', async () => {
        const now = new Date();
        const addDays = (n: number) =>
            new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n))
                .toISOString()
                .slice(0, 10);

        docRepo.find.mockResolvedValue([
            {
                id: 'd1',
                employeeId: 'e1',
                employee: { fullName: 'Sok Dara', employeeCode: 'EMP-001' },
                title: 'Expired Contract',
                docType: 'contract',
                fileName: 'c1.pdf',
                mimeType: 'application/pdf',
                fileSize: 100,
                expiryDate: addDays(-2),
                notes: null,
                createdAt: now,
            },
            {
                id: 'd2',
                employeeId: 'e2',
                employee: { fullName: 'Chan Mony', employeeCode: 'EMP-002' },
                title: 'Expiring Soon',
                docType: 'id_card',
                fileName: 'id.png',
                mimeType: 'image/png',
                fileSize: 200,
                expiryDate: addDays(10),
                notes: null,
                createdAt: now,
            },
            {
                id: 'd3',
                employeeId: 'e3',
                employee: { fullName: 'Far Future', employeeCode: 'EMP-003' },
                title: 'Long Contract',
                docType: 'contract',
                fileName: 'c3.pdf',
                mimeType: 'application/pdf',
                fileSize: 300,
                expiryDate: addDays(90),
                notes: null,
                createdAt: now,
            },
        ]);

        const res = await service.getExpiringDocuments(30);
        expect(res.map((r) => r.id)).toEqual(['d1', 'd2']);
        expect(res[0].isExpired).toBe(true);
        expect(res[0].daysRemaining).toBe(-2);
        expect(res[1].isExpired).toBe(false);
        expect(res[1].daysRemaining).toBe(10);
    });

    it('reads and deletes a stored document file', async () => {
        const relPath = path.join('emp-1', 'file.png');
        const fullPath = path.join(tmpDir, relPath);
        await fs.mkdir(path.dirname(fullPath), { recursive: true });
        await fs.writeFile(fullPath, Buffer.from('png-bytes'));

        docRepo.findOne.mockResolvedValue({
            id: 'doc-1',
            employeeId: 'emp-1',
            title: 'ID Card',
            docType: 'id_card',
            fileName: 'id.png',
            mimeType: 'image/png',
            fileSize: 9,
            storagePath: relPath,
        });
        docRepo.delete.mockResolvedValue({ affected: 1 });

        const { buffer } = await service.getDocumentFile('emp-1', 'doc-1');
        expect(buffer.toString()).toBe('png-bytes');

        const delRes = await service.removeDocument('emp-1', 'doc-1', 'admin-1');
        expect(delRes).toEqual({ deleted: true, id: 'doc-1' });
        expect(docRepo.delete).toHaveBeenCalledWith({ id: 'doc-1' });
        expect(audit.log).toHaveBeenCalled();
        await expect(fs.stat(fullPath)).rejects.toThrow();
    });
});
