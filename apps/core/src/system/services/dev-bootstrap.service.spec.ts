import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { DevBootstrapService } from './dev-bootstrap.service';
import { Role } from '../../rbac/entities/role.entity';
import { Permission } from '../../rbac/entities/permission.entity';
import { RolePermission } from '../../rbac/entities/role-permission.entity';
import { Scope } from '../../scopes/entities/scope.entity';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { SystemConfig } from '../entities/system-config.entity';
import { User } from '../../users/entities/user.entity';
import { UserRole } from '../../rbac/entities/user-role.entity';

function createInMemoryRepo<T extends Record<string, any>>(
    seedRows: T[] = [],
    keyField: keyof T = 'id',
) {
    const rows = [...seedRows];
    return {
        _rows: rows,
        count: jest.fn(async () => rows.length),
        find: jest.fn(async (opts?: any) => {
            if (opts?.where?.isDefault !== undefined) {
                return rows.filter((r) => r.isDefault === opts.where.isDefault);
            }
            return [...rows];
        }),
        findOne: jest.fn(async ({ where }: any) => {
            return (
                rows.find((row) =>
                    Object.entries(where).every(([k, v]) => row[k] === v),
                ) ?? null
            );
        }),
        create: jest.fn((entity: T) => ({ ...entity })),
        save: jest.fn(async (entity: T) => {
            const idx = rows.findIndex(
                (r) =>
                    entity[keyField] !== undefined &&
                    r[keyField] === entity[keyField],
            );
            const saved = {
                id: entity.id ?? `id-${rows.length + 1}`,
                ...entity,
            };
            if (idx >= 0) {
                rows[idx] = saved;
            } else {
                rows.push(saved);
            }
            return saved;
        }),
        delete: jest.fn(async (where: Partial<T>) => {
            for (let i = rows.length - 1; i >= 0; i--) {
                if (Object.entries(where).every(([k, v]) => rows[i][k] === v)) {
                    rows.splice(i, 1);
                }
            }
            return { affected: 1 };
        }),
    };
}

describe('DevBootstrapService', () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSeedDemo = process.env.SEED_DEMO_APPS;
    const prevCreateAdmin = process.env.CREATE_DEV_ADMIN;

    afterEach(() => {
        process.env.NODE_ENV = prevNodeEnv;
        if (prevSeedDemo === undefined) delete process.env.SEED_DEMO_APPS;
        else process.env.SEED_DEMO_APPS = prevSeedDemo;
        if (prevCreateAdmin === undefined) delete process.env.CREATE_DEV_ADMIN;
        else process.env.CREATE_DEV_ADMIN = prevCreateAdmin;
    });

    function buildService(dbType: 'sqlite' | 'postgres') {
        const roles = createInMemoryRepo<any>([], 'code');
        const permissions = createInMemoryRepo<any>([], 'code');
        const rolePermissions = createInMemoryRepo<any>([], 'id');
        const scopes = createInMemoryRepo<any>([], 'name');
        const apps = createInMemoryRepo<any>([], 'appCode');
        const systemConfigs = createInMemoryRepo<any>([], 'id');
        const users = createInMemoryRepo<any>([], 'email');
        const userRoles = createInMemoryRepo<any>([], 'id');

        const repoMap = new Map<any, any>([
            [Role, roles],
            [Permission, permissions],
            [RolePermission, rolePermissions],
            [Scope, scopes],
            [AppSetting, apps],
            [SystemConfig, systemConfigs],
            [User, users],
            [UserRole, userRoles],
        ]);

        const dataSource = {
            getRepository: jest.fn((entity: any) => repoMap.get(entity)),
        } as unknown as DataSource;

        const config = {
            get: jest.fn((key: string) => {
                if (key === 'database.type') return dbType;
                if (key === 'database.sqliteStorage') return ':memory:';
                if (key === 'PORT') return 8080;
                return undefined;
            }),
        } as unknown as ConfigService;

        return {
            service: new DevBootstrapService(dataSource, config),
            roles,
            apps,
            users,
            scopes,
            permissions,
            systemConfigs,
        };
    }

    it('seeds only angkorgate-console on clean SQLite dev boot (no clinic-app or demo-app)', async () => {
        process.env.NODE_ENV = 'development';
        delete process.env.SEED_DEMO_APPS;
        process.env.CREATE_DEV_ADMIN = 'false';

        const { service, apps, users, scopes, permissions, systemConfigs, roles } = buildService('sqlite');
        await service.bootstrap();

        expect(roles._rows.map((r) => r.code)).toContain('GUEST');
        expect(roles._rows.map((r) => r.code)).not.toContain('CUSTOMER');
        expect(systemConfigs._rows).toHaveLength(1);
        expect(systemConfigs._rows[0].defaultRegisterRoles).toEqual(['GUEST']);
        expect(systemConfigs._rows[0].logoSize).toBeNull();
        expect(systemConfigs._rows[0].sidebarLogoSize).toBeNull();

        const appCodes = apps._rows.map((a) => a.appCode);
        expect(appCodes).toEqual(['angkorgate-console', 'angkorhr']);
        expect(scopes._rows.map((s) => s.name)).not.toContain('erp:customer');
        expect(scopes._rows.map((s) => s.name)).not.toContain('hr:employee');
        expect(permissions._rows.map((p) => p.code)).not.toContain('customer:read');
        expect(permissions._rows.map((p) => p.code)).not.toContain('customer:write');
        expect(permissions._rows.map((p) => p.code)).not.toContain('employee:read');
        expect(permissions._rows.map((p) => p.code)).not.toContain('employee:write');
        expect(apps._rows[0].validRedirectUris).not.toContain(
            'https://oidcdebugger.com/debug',
        );
        expect(apps._rows[0].webOrigins).not.toContain(
            'https://oidcdebugger.com',
        );
        expect(users._rows).toHaveLength(0);
    });

    it('seeds demo-app only when SEED_DEMO_APPS=true and never seeds clinic-app', async () => {
        process.env.NODE_ENV = 'development';
        process.env.SEED_DEMO_APPS = 'true';
        process.env.CREATE_DEV_ADMIN = 'false';

        const { service, apps } = buildService('sqlite');
        await service.bootstrap();

        const appCodes = apps._rows.map((a) => a.appCode);
        expect(appCodes).toEqual(['angkorgate-console', 'angkorhr', 'demo-app']);
        expect(appCodes).not.toContain('clinic-app');
    });

    it('migrates legacy CUSTOMER default role to GUEST on existing SQLite DBs', async () => {
        process.env.NODE_ENV = 'development';
        process.env.CREATE_DEV_ADMIN = 'false';

        const { service, roles, systemConfigs } = buildService('sqlite');
        roles._rows.push({
            id: 'role-legacy-customer',
            code: 'CUSTOMER',
            name: 'Customer',
            description: 'Legacy customer role',
            isSystem: true,
            appCode: null,
        });
        systemConfigs._rows.push({
            id: 'default',
            defaultRegisterRoles: ['CUSTOMER'],
        });

        await service.bootstrap();

        expect(roles._rows.map((r) => r.code)).toEqual(['GUEST']);
        expect(roles._rows[0].name).toBe('Guest');
        expect(systemConfigs._rows[0].defaultRegisterRoles).toEqual(['GUEST']);
    });

    it('ensures angkorgate-console on postgres boot without seeding dev users or demo apps', async () => {
        process.env.NODE_ENV = 'production';
        process.env.SEED_DEMO_APPS = 'true';

        const { service, apps, users } = buildService('postgres');
        await service.bootstrap();

        expect(apps._rows.map((a) => a.appCode)).toEqual(['angkorgate-console']);
        expect(users._rows).toHaveLength(0);
    });
});
