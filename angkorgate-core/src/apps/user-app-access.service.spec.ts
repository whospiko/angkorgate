import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { createMockRepository } from '../../test/mocks/repository.mock';
import { Employee } from '../employees/entities/employee.entity';
import { User } from '../users/entities/user.entity';
import { AppSetting } from './entities/app-setting.entity';
import { UserAppAccess } from './entities/user-app-access.entity';
import { UserAppAccessService } from './user-app-access.service';

describe('UserAppAccessService', () => {
    let service: UserAppAccessService;
    let accessRepo: ReturnType<typeof createMockRepository>;
    let appRepo: ReturnType<typeof createMockRepository>;
    let userRepo: ReturnType<typeof createMockRepository>;
    let employeeRepo: ReturnType<typeof createMockRepository>;
    let mockDataSource: { transaction: jest.Mock };

    beforeEach(async () => {
        accessRepo = createMockRepository<UserAppAccess>();
        appRepo = createMockRepository<AppSetting>();
        userRepo = createMockRepository<User>();
        employeeRepo = createMockRepository<Employee>();

        mockDataSource = {
            transaction: jest.fn().mockImplementation(async (cb) => {
                const manager = {
                    getRepository: jest.fn().mockReturnValue(accessRepo),
                };
                return cb(manager);
            }),
        };

        const module = await Test.createTestingModule({
            providers: [
                UserAppAccessService,
                { provide: getRepositoryToken(UserAppAccess), useValue: accessRepo },
                { provide: getRepositoryToken(AppSetting), useValue: appRepo },
                { provide: getRepositoryToken(User), useValue: userRepo },
                { provide: getRepositoryToken(Employee), useValue: employeeRepo },
                { provide: DataSource, useValue: mockDataSource },
            ],
        }).compile();

        service = module.get(UserAppAccessService);
    });

    describe('hasAccess', () => {
        it('returns true when count > 0 and false otherwise', async () => {
            accessRepo.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
            expect(await service.hasAccess('app-1', 'u1')).toBe(true);
            expect(await service.hasAccess('app-1', 'u2')).toBe(false);
        });
    });

    describe('validateAppCodes', () => {
        it('returns apps for valid codes and throws BadRequestException for unknown codes', async () => {
            appRepo.find.mockResolvedValue([{ id: 'app-1', appCode: 'clinic' }]);
            const res = await service.validateAppCodes(['clinic', 'clinic']);
            expect(res).toHaveLength(1);

            appRepo.find.mockResolvedValue([{ id: 'app-1', appCode: 'clinic' }]);
            await expect(
                service.validateAppCodes(['clinic', 'missing-app']),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('getAppUsers', () => {
        it('throws NotFoundException when app does not exist', async () => {
            appRepo.findOne.mockResolvedValue(null);
            await expect(service.getAppUsers('missing')).rejects.toThrow(NotFoundException);
        });

        it('returns assigned users with hydrated fullName', async () => {
            const assignedAt = new Date('2026-01-01T00:00:00Z');
            appRepo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'clinic',
                requireAppAssignment: true,
            });
            accessRepo.createQueryBuilder.mockReturnValue({
                innerJoinAndSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([
                    {
                        userId: 'u1',
                        appId: 'app-1',
                        assignedAt,
                        assignedBy: 'admin-1',
                        user: {
                            id: 'u1',
                            email: 'dr@clinic.local',
                            phone: null,
                            isActive: true,
                        },
                    },
                ]),
            });
            employeeRepo.createQueryBuilder.mockReturnValue({
                select: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([
                    { userId: 'u1', fullName: 'Dr. Sok' },
                ]),
            });

            const res = await service.getAppUsers('clinic');
            expect(res).toEqual({
                appCode: 'clinic',
                requireAppAssignment: true,
                users: [
                    {
                        id: 'u1',
                        email: 'dr@clinic.local',
                        phone: null,
                        fullName: 'Dr. Sok',
                        isActive: true,
                        assignedAt,
                        assignedBy: 'admin-1',
                    },
                ],
            });
        });
    });

    describe('setAppUsers', () => {
        it('throws BadRequestException if any userId does not exist', async () => {
            appRepo.findOne.mockResolvedValue({ id: 'app-1', appCode: 'clinic' });
            userRepo.find.mockResolvedValue([{ id: 'u1' }]);

            await expect(
                service.setAppUsers('clinic', ['u1', 'u-missing'], 'admin-1'),
            ).rejects.toThrow(BadRequestException);
        });

        it('diffs and updates app user assignments inside a transaction', async () => {
            appRepo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'clinic',
                requireAppAssignment: true,
            });
            userRepo.find.mockResolvedValue([{ id: 'u2' }]);
            accessRepo.find.mockResolvedValue([
                { appId: 'app-1', userId: 'u1' },
            ]);
            accessRepo.create.mockImplementation((d) => d);
            accessRepo.save.mockResolvedValue([]);
            accessRepo.createQueryBuilder.mockReturnValue({
                innerJoinAndSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([]),
            });

            await service.setAppUsers('clinic', ['u2'], 'admin-1');

            expect(mockDataSource.transaction).toHaveBeenCalled();
            expect(accessRepo.delete).toHaveBeenCalledWith({
                appId: 'app-1',
                userId: expect.anything(),
            });
            expect(accessRepo.save).toHaveBeenCalledWith([
                expect.objectContaining({
                    appId: 'app-1',
                    userId: 'u2',
                    assignedBy: 'admin-1',
                }),
            ]);
        });
    });

    describe('assignUserToApp & removeUserFromApp', () => {
        it('assigns user idempotently', async () => {
            const now = new Date();
            appRepo.findOne.mockResolvedValue({ id: 'app-1', appCode: 'clinic' });
            userRepo.findOne.mockResolvedValue({ id: 'u1' });
            accessRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({
                appId: 'app-1',
                userId: 'u1',
                assignedAt: now,
                assignedBy: 'admin-1',
            });
            accessRepo.create.mockImplementation((d) => d);
            accessRepo.save.mockImplementation((d) =>
                Promise.resolve({ assignedAt: now, ...d }),
            );

            const first = await service.assignUserToApp('clinic', 'u1', 'admin-1');
            expect(first.assigned).toBe(true);
            expect(accessRepo.save).toHaveBeenCalledTimes(1);

            const second = await service.assignUserToApp('clinic', 'u1', 'admin-1');
            expect(second.assigned).toBe(true);
            expect(accessRepo.save).toHaveBeenCalledTimes(1);
        });

        it('removes user assignment', async () => {
            appRepo.findOne.mockResolvedValue({ id: 'app-1', appCode: 'clinic' });
            await service.removeUserFromApp('clinic', 'u1');
            expect(accessRepo.delete).toHaveBeenCalledWith({
                appId: 'app-1',
                userId: 'u1',
            });
        });
    });

    describe('getUserApps & setUserApps', () => {
        it('throws NotFoundException when user does not exist', async () => {
            userRepo.findOne.mockResolvedValue(null);
            await expect(service.getUserApps('missing')).rejects.toThrow(NotFoundException);
            await expect(service.setUserApps('missing', ['clinic'])).rejects.toThrow(NotFoundException);
        });

        it('returns assigned apps for a user', async () => {
            const assignedAt = new Date('2026-01-01T00:00:00Z');
            userRepo.findOne.mockResolvedValue({ id: 'u1' });
            accessRepo.createQueryBuilder.mockReturnValue({
                innerJoinAndSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([
                    {
                        userId: 'u1',
                        appId: 'app-1',
                        assignedAt,
                        assignedBy: 'admin-1',
                        app: {
                            id: 'app-1',
                            appCode: 'clinic',
                            name: 'Clinic App',
                            description: 'EHR',
                            requireAppAssignment: true,
                        },
                    },
                ]),
            });

            const apps = await service.getUserApps('u1');
            expect(apps).toEqual([
                {
                    appId: 'app-1',
                    appCode: 'clinic',
                    name: 'Clinic App',
                    description: 'EHR',
                    requireAppAssignment: true,
                    assignedAt,
                    assignedBy: 'admin-1',
                },
            ]);
        });

        it('replaces user apps cleanly and validates appCodes', async () => {
            userRepo.findOne.mockResolvedValue({ id: 'u1' });
            appRepo.find.mockResolvedValue([
                { id: 'app-2', appCode: 'shortcourse' },
            ]);
            accessRepo.find.mockResolvedValue([
                { userId: 'u1', appId: 'app-1' },
            ]);
            accessRepo.create.mockImplementation((d) => d);
            accessRepo.save.mockResolvedValue([]);
            accessRepo.createQueryBuilder.mockReturnValue({
                innerJoinAndSelect: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                getMany: jest.fn().mockResolvedValue([]),
            });

            await service.setUserApps('u1', ['shortcourse'], 'admin-1');
            expect(accessRepo.delete).toHaveBeenCalledWith({
                userId: 'u1',
                appId: expect.anything(),
            });
            expect(accessRepo.save).toHaveBeenCalledWith([
                expect.objectContaining({
                    userId: 'u1',
                    appId: 'app-2',
                    assignedBy: 'admin-1',
                }),
            ]);
        });
    });
});
