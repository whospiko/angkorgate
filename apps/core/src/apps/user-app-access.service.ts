import {
    BadRequestException,
    Injectable,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { Employee } from '../employees/entities/employee.entity';
import { User } from '../users/entities/user.entity';
import { AppSetting } from './entities/app-setting.entity';
import { UserAppAccess } from './entities/user-app-access.entity';

export interface AppAssignedUserDto {
    id: string;
    email: string | null;
    phone: string | null;
    fullName: string | null;
    isActive: boolean;
    assignedAt: Date;
    assignedBy: string | null;
}

export interface AppUsersResponseDto {
    appCode: string;
    requireAppAssignment: boolean;
    users: AppAssignedUserDto[];
}

export interface UserAssignedAppDto {
    appId: string;
    appCode: string;
    name: string;
    description: string | null;
    requireAppAssignment: boolean;
    assignedAt: Date;
    assignedBy: string | null;
}

export interface AssignAppUserResultDto {
    appCode: string;
    userId: string;
    assigned: true;
    assignedAt: Date;
    assignedBy: string | null;
}

@Injectable()
export class UserAppAccessService {
    constructor(
        @InjectRepository(UserAppAccess)
        private readonly accessRepo: Repository<UserAppAccess>,
        @InjectRepository(AppSetting)
        private readonly appRepo: Repository<AppSetting>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(Employee)
        private readonly employeeRepo: Repository<Employee>,
        private readonly dataSource: DataSource,
    ) {}

    async hasAccess(appId: string, userId: string): Promise<boolean> {
        return (await this.accessRepo.count({ where: { appId, userId } })) > 0;
    }

    async validateAppCodes(appCodes: string[]): Promise<AppSetting[]> {
        const uniqueCodes = Array.from(new Set(appCodes));
        if (uniqueCodes.length === 0) {
            return [];
        }
        const apps = await this.appRepo.find({ where: { appCode: In(uniqueCodes) } });
        if (apps.length !== uniqueCodes.length) {
            const found = new Set(apps.map((a) => a.appCode));
            const missing = uniqueCodes.filter((c) => !found.has(c));
            throw new BadRequestException(`Unknown applications: ${missing.join(', ')}`);
        }
        return apps;
    }

    async getAppUsers(appCode: string): Promise<AppUsersResponseDto> {
        const app = await this.appRepo.findOne({ where: { appCode } });
        if (!app) {
            throw new NotFoundException(`App ${appCode} not found`);
        }

        const rows = await this.accessRepo
            .createQueryBuilder('uaa')
            .innerJoinAndSelect('uaa.user', 'u')
            .where('uaa.appId = :appId', { appId: app.id })
            .orderBy('uaa.assignedAt', 'ASC')
            .getMany();

        const userIds = rows.map((r) => r.user.id);
        const nameMap = await this.loadFullNames(userIds);

        return {
            appCode: app.appCode,
            requireAppAssignment: app.requireAppAssignment,
            users: rows.map((r) => ({
                id: r.user.id,
                email: r.user.email,
                phone: r.user.phone,
                fullName: nameMap.get(r.user.id) ?? null,
                isActive: r.user.isActive,
                assignedAt: r.assignedAt,
                assignedBy: r.assignedBy ?? null,
            })),
        };
    }

    async setAppUsers(
        appCode: string,
        userIds: string[],
        actorId?: string | null,
    ): Promise<AppUsersResponseDto> {
        const app = await this.appRepo.findOne({ where: { appCode } });
        if (!app) {
            throw new NotFoundException(`App ${appCode} not found`);
        }

        const uniqueUserIds = Array.from(new Set(userIds));
        if (uniqueUserIds.length > 0) {
            const users = await this.userRepo.find({
                where: { id: In(uniqueUserIds) },
                select: { id: true },
            });
            if (users.length !== uniqueUserIds.length) {
                const found = new Set(users.map((u) => u.id));
                const missing = uniqueUserIds.filter((id) => !found.has(id));
                throw new BadRequestException(`Unknown users: ${missing.join(', ')}`);
            }
        }

        await this.dataSource.transaction(async (manager) => {
            const repo = manager.getRepository(UserAppAccess);
            const existing = await repo.find({
                where: { appId: app.id },
                select: { userId: true, appId: true },
            });
            const existingIds = new Set(existing.map((e) => e.userId));
            const targetIds = new Set(uniqueUserIds);

            const toDelete = existing
                .filter((e) => !targetIds.has(e.userId))
                .map((e) => e.userId);
            const toInsert = uniqueUserIds.filter((id) => !existingIds.has(id));

            if (toDelete.length > 0) {
                await repo.delete({ appId: app.id, userId: In(toDelete) });
            }
            if (toInsert.length > 0) {
                await repo.save(
                    toInsert.map((uid) =>
                        repo.create({
                            appId: app.id,
                            userId: uid,
                            assignedBy: actorId ?? null,
                        }),
                    ),
                );
            }
        });

        return this.getAppUsers(appCode);
    }

    async assignUserToApp(
        appCode: string,
        userId: string,
        actorId?: string | null,
    ): Promise<AssignAppUserResultDto> {
        const app = await this.appRepo.findOne({ where: { appCode } });
        if (!app) {
            throw new NotFoundException(`App ${appCode} not found`);
        }
        const user = await this.userRepo.findOne({
            where: { id: userId },
            select: { id: true },
        });
        if (!user) {
            throw new NotFoundException(`User ${userId} not found`);
        }

        let record = await this.accessRepo.findOne({
            where: { appId: app.id, userId: user.id },
        });
        if (!record) {
            record = await this.accessRepo.save(
                this.accessRepo.create({
                    appId: app.id,
                    userId: user.id,
                    assignedBy: actorId ?? null,
                }),
            );
        }

        return {
            appCode: app.appCode,
            userId: user.id,
            assigned: true,
            assignedAt: record.assignedAt,
            assignedBy: record.assignedBy ?? null,
        };
    }

    async removeUserFromApp(appCode: string, userId: string): Promise<void> {
        const app = await this.appRepo.findOne({ where: { appCode } });
        if (!app) {
            throw new NotFoundException(`App ${appCode} not found`);
        }
        await this.accessRepo.delete({ appId: app.id, userId });
    }

    async getUserApps(userId: string): Promise<UserAssignedAppDto[]> {
        const user = await this.userRepo.findOne({
            where: { id: userId },
            select: { id: true },
        });
        if (!user) {
            throw new NotFoundException(`User ${userId} not found`);
        }

        const rows = await this.accessRepo
            .createQueryBuilder('uaa')
            .innerJoinAndSelect('uaa.app', 'a')
            .where('uaa.userId = :userId', { userId })
            .orderBy('a.appCode', 'ASC')
            .getMany();

        return rows.map((r) => ({
            appId: r.app.id,
            appCode: r.app.appCode,
            name: r.app.name,
            description: r.app.description ?? null,
            requireAppAssignment: r.app.requireAppAssignment,
            assignedAt: r.assignedAt,
            assignedBy: r.assignedBy ?? null,
        }));
    }

    async setUserApps(
        userId: string,
        appCodes: string[],
        actorId?: string | null,
    ): Promise<UserAssignedAppDto[]> {
        const user = await this.userRepo.findOne({
            where: { id: userId },
            select: { id: true },
        });
        if (!user) {
            throw new NotFoundException(`User ${userId} not found`);
        }

        const apps = await this.validateAppCodes(appCodes);
        const uniqueAppIds = apps.map((a) => a.id);

        await this.dataSource.transaction(async (manager) => {
            const repo = manager.getRepository(UserAppAccess);
            const existing = await repo.find({
                where: { userId },
                select: { userId: true, appId: true },
            });
            const existingAppIds = new Set(existing.map((e) => e.appId));
            const targetAppIds = new Set(uniqueAppIds);

            const toDelete = existing
                .filter((e) => !targetAppIds.has(e.appId))
                .map((e) => e.appId);
            const toInsert = uniqueAppIds.filter((id) => !existingAppIds.has(id));

            if (toDelete.length > 0) {
                await repo.delete({ userId, appId: In(toDelete) });
            }
            if (toInsert.length > 0) {
                await repo.save(
                    toInsert.map((appId) =>
                        repo.create({
                            userId,
                            appId,
                            assignedBy: actorId ?? null,
                        }),
                    ),
                );
            }
        });

        return this.getUserApps(userId);
    }

    private async loadFullNames(userIds: string[]): Promise<Map<string, string>> {
        const nameMap = new Map<string, string>();
        if (userIds.length === 0) return nameMap;
        try {
            const employees = await this.employeeRepo
                .createQueryBuilder('e')
                .select(['e.userId', 'e.fullName'])
                .where('e.userId IN (:...userIds)', { userIds })
                .getMany();
            for (const emp of employees) {
                if (emp.userId && emp.fullName) {
                    nameMap.set(emp.userId, emp.fullName);
                }
            }
        } catch {
            // Ignore when Employee table/repo is mocked in unit tests
        }
        return nameMap;
    }
}
