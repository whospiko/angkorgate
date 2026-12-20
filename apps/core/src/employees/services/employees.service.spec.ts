import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { EmployeesService } from './employees.service';
import { Employee } from '../entities/employee.entity';
import { UsersService } from '../../users/services/users.service';
import { AuditService } from '../../audit/services/audit.service';
import { createMockRepository } from '../../../test/mocks/repository.mock';

describe('EmployeesService', () => {
    let service: EmployeesService;
    let repo: ReturnType<typeof createMockRepository>;
    let users: { exists: jest.Mock; setActive: jest.Mock };
    let audit: { log: jest.Mock };

    beforeEach(async () => {
        repo = createMockRepository<Employee>();
        users = { exists: jest.fn().mockResolvedValue(true), setActive: jest.fn().mockResolvedValue(undefined) };
        audit = { log: jest.fn().mockResolvedValue(undefined) };

        const module = await Test.createTestingModule({
            providers: [
                EmployeesService,
                { provide: getRepositoryToken(Employee), useValue: repo },
                { provide: UsersService, useValue: users },
                { provide: AuditService, useValue: audit },
            ],
        }).compile();

        service = module.get(EmployeesService);
    });

    it('auto-generates EMP-0002 when employeeCode is omitted and EMP-0001 exists', async () => {
        repo.manager.transaction = jest.fn(async (cb: (em: any) => Promise<any>) =>
            cb({
                createQueryBuilder: jest.fn().mockReturnValue({
                    where: jest.fn().mockReturnThis(),
                    withDeleted: jest.fn().mockReturnThis(),
                    setLock: jest.fn().mockReturnThis(),
                    select: jest.fn().mockReturnThis(),
                    getMany: jest.fn().mockResolvedValue([{ employeeCode: 'EMP-0001' }]),
                }),
            }),
        ) as never;
        repo.findOne.mockResolvedValue(null);
        repo.create.mockImplementation((d) => d);
        repo.save.mockImplementation(async (d) => ({
            id: 'e1',
            employmentStatus: 'ACTIVE',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...d,
        }));

        const res = await service.create({ fullName: 'Dr. Sokha' });
        expect(res.employeeCode).toBe('EMP-0002');
    });

    it('rejects duplicate employeeCode', async () => {
        repo.findOne.mockResolvedValue({ id: 'existing' } as never);
        await expect(
            service.create({ employeeCode: 'EMP-001', fullName: 'Dup' }),
        ).rejects.toThrow(ConflictException);
    });

    it('preserves positions in findAll response', async () => {
        const qb = {
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            skip: jest.fn().mockReturnThis(),
            take: jest.fn().mockReturnThis(),
            getManyAndCount: jest.fn().mockResolvedValue([
                [
                    {
                        id: 'e1',
                        userId: null,
                        employeeCode: 'EMP-001',
                        fullName: 'Jane',
                        employmentStatus: 'ACTIVE',
                        createdAt: new Date(),
                        updatedAt: new Date(),
                        positions: [
                            {
                                id: 'p1',
                                isPrimary: true,
                                jobTitle: { code: 'DOCTOR', name: 'Doctor' },
                                department: { code: 'ORTHO', name: 'Orthopedics' },
                            },
                        ],
                    },
                ],
                1,
            ]),
        };
        repo.createQueryBuilder.mockReturnValue(qb as never);

        const res = await service.findAll({ search: 'jane' });
        expect(res.data[0].positions).toHaveLength(1);
        expect(res.data[0].positions![0].jobTitle.code).toBe('DOCTOR');
    });

    it('rejects invalid employment status', async () => {
        await expect(service.setStatus('e1', 'PROBATION')).rejects.toThrow(BadRequestException);
    });

    it('clears userId and soft-deletes employee on remove', async () => {
        repo.findOne.mockResolvedValue({
            id: 'e1',
            userId: 'u1',
            employeeCode: 'EMP-001',
            fullName: 'Jane',
        } as never);
        repo.update.mockResolvedValue({ affected: 1 } as never);
        repo.softDelete.mockResolvedValue({ affected: 1 } as never);

        await service.remove('e1', 'admin1');
        expect(repo.update).toHaveBeenCalledWith('e1', { userId: null });
        expect(repo.softDelete).toHaveBeenCalledWith('e1');
    });

    it('throws NotFoundException when linking missing user', async () => {
        repo.findOne.mockResolvedValue({ id: 'e1', userId: null } as never);
        users.exists.mockResolvedValue(false);

        await expect(service.linkUser('e1', 'u-missing')).rejects.toThrow(NotFoundException);
    });

    it('builds nested org chart from managerId', async () => {
        repo.find.mockResolvedValue([
            {
                id: 'e1',
                employeeCode: 'EMP-0001',
                fullName: 'Chief Doctor',
                employmentStatus: 'ACTIVE',
                employmentType: 'FULL_TIME',
                managerId: null,
                positions: [],
            },
            {
                id: 'e2',
                employeeCode: 'EMP-0002',
                fullName: 'Junior Doctor',
                employmentStatus: 'ACTIVE',
                employmentType: 'FULL_TIME',
                managerId: 'e1',
                positions: [],
            },
        ] as never);

        const chart = await service.getOrgChart();
        expect(chart).toHaveLength(1);
        expect(chart[0].employeeCode).toBe('EMP-0001');
        expect(chart[0].children).toHaveLength(1);
        expect(chart[0].children[0].employeeCode).toBe('EMP-0002');
    });

    it('rejects circular managerId on update', async () => {
        repo.findOne.mockResolvedValue({ id: 'e1', managerId: null } as never);
        repo.find.mockResolvedValue([
            { id: 'e1', managerId: null },
            { id: 'e2', managerId: 'e1' },
        ] as never);

        await expect(service.update('e1', { managerId: 'e2' })).rejects.toThrow(
            'Circular reporting hierarchy is not allowed',
        );
    });

    it('exports employees CSV payload', async () => {
        const qb = {
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            skip: jest.fn().mockReturnThis(),
            take: jest.fn().mockReturnThis(),
            getManyAndCount: jest.fn().mockResolvedValue([
                [
                    {
                        id: 'e1',
                        employeeCode: 'EMP-0001',
                        fullName: 'Dr. Sokha',
                        employmentStatus: 'ACTIVE',
                        employmentType: 'FULL_TIME',
                        managerId: null,
                        hireDate: '2025-01-01',
                        terminationDate: null,
                        createdAt: new Date('2026-01-01T00:00:00Z'),
                        positions: [
                            {
                                isPrimary: true,
                                department: { name: 'Cardiology' },
                                jobTitle: { name: 'Cardiologist' },
                            },
                        ],
                    },
                ],
                1,
            ]),
        };
        repo.createQueryBuilder.mockReturnValue(qb as never);

        const exported = await service.exportCsv({});
        expect(exported.filename).toBe('employees-export.csv');
        expect(exported.total).toBe(1);
        expect(exported.csv).toContain('EMP-0001');
        expect(exported.csv).toContain('Cardiology');
    });

    it('skips duplicates during employee bulk import when skipDuplicates is true', async () => {
        repo.findOne.mockResolvedValue({
            id: 'e1',
            employeeCode: 'EMP-0001',
            phone: '+85512345678',
        } as never);

        const res = await service.importBulk(
            [
                {
                    employeeCode: 'EMP-0001',
                    fullName: 'Duplicate Staff',
                },
            ],
            true,
            'admin1',
        );

        expect(res.createdCount).toBe(0);
        expect(res.skippedCount).toBe(1);
        expect(res.skipped[0].existingCode).toBe('EMP-0001');
    });

    it('auto-deactivates linked user account when employee is terminated or resigned', async () => {
        repo.findOne.mockResolvedValue({
            id: 'e1',
            employeeCode: 'EMP-0001',
            userId: 'user-1',
            employmentStatus: 'ACTIVE',
        } as never);
        repo.update = jest.fn().mockResolvedValue({ affected: 1 });

        await service.setStatus('e1', 'TERMINATED', 'admin-1');

        expect(repo.update).toHaveBeenCalledWith(
            'e1',
            expect.objectContaining({
                employmentStatus: 'TERMINATED',
                terminationDate: expect.any(String),
            }),
        );
        expect(users.setActive).toHaveBeenCalledWith('user-1', false);
    });

    it('validates appCode and syncs user_app_access when creating scoped staff', async () => {
        const appAccess = {
            validateAppCodes: jest.fn().mockResolvedValue([{ appCode: 'clinic-app' }]),
            assignUserToApp: jest.fn().mockResolvedValue({ assigned: true }),
        };
        const scopedService = new EmployeesService(
            repo as never,
            users as never,
            audit as never,
            undefined,
            appAccess as never,
        );
        repo.findOne.mockResolvedValue(null);
        repo.create.mockImplementation((d) => d);
        repo.save.mockImplementation(async (d) => ({
            id: 'e2',
            employmentStatus: 'ACTIVE',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...d,
        }));

        const created = await scopedService.create(
            {
                employeeCode: 'EMP-0100',
                fullName: 'Dr. Dara',
                userId: 'user-9',
                appCode: ' clinic-app ',
            },
            'admin-1',
        );

        expect(created.appCode).toBe('clinic-app');
        expect(appAccess.validateAppCodes).toHaveBeenCalledWith(['clinic-app']);
        expect(appAccess.assignUserToApp).toHaveBeenCalledWith('clinic-app', 'user-9', 'admin-1');
    });

    it('filters findAll by appCode and _global scope', async () => {
        const qb = {
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            skip: jest.fn().mockReturnThis(),
            take: jest.fn().mockReturnThis(),
            getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        };
        repo.createQueryBuilder.mockReturnValue(qb as never);

        await service.findAll({ appCode: 'clinic-app' });
        expect(qb.andWhere).toHaveBeenCalledWith('e.appCode = :hrAppCode', {
            hrAppCode: 'clinic-app',
        });

        await service.findAll({ appCode: '_global' });
        expect(qb.andWhere).toHaveBeenCalledWith('e.appCode IS NULL');
    });

    it('filters findAll by employmentType and normalizes findByCodeOrFail lookup', async () => {
        const qb = {
            leftJoinAndSelect: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            skip: jest.fn().mockReturnThis(),
            take: jest.fn().mockReturnThis(),
            getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
        };
        repo.createQueryBuilder.mockReturnValue(qb as never);

        await service.findAll({ employmentType: 'contractor' });
        expect(qb.andWhere).toHaveBeenCalledWith('e.employmentType = :employmentType', {
            employmentType: 'CONTRACTOR',
        });

        repo.findOne.mockResolvedValue({
            id: 'e1',
            userId: null,
            employeeCode: 'EMP-0001',
            fullName: 'Sokha',
            employmentStatus: 'ACTIVE',
            employmentType: 'FULL_TIME',
            createdAt: new Date(),
            updatedAt: new Date(),
        } as never);

        const found = await service.findByCodeOrFail(' emp-0001 ');
        expect(repo.findOne).toHaveBeenCalledWith({
            where: { employeeCode: 'EMP-0001' },
            relations: {
                positions: { jobTitle: true, department: true },
                schedules: true,
            },
        });
        expect(found.employeeCode).toBe('EMP-0001');
    });
});
