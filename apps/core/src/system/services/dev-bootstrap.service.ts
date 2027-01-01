import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { Role } from '../../rbac/entities/role.entity';
import { Permission } from '../../rbac/entities/permission.entity';
import { RolePermission } from '../../rbac/entities/role-permission.entity';
import { UserRole } from '../../rbac/entities/user-role.entity';
import { User } from '../../users/entities/user.entity';
import { Scope } from '../../scopes/entities/scope.entity';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { SystemConfig } from '../entities/system-config.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { isSqlite } from '../../common/utils/db-types.util';
import { REMOVED_HR_TABLES } from '../../database/migrations/1700000050000-RemoveEmployeeFeature';
import { REMOVED_LEGACY_ROLES } from '../../database/migrations/1700000052000-RemoveLegacyHrRoles';
import {
    SEED_PERMISSIONS,
    SEED_ROLE_PERMISSIONS,
    SEED_ROLES,
} from '../../database/migrations/1700000001100-SeedRbac';
import {
    DEFAULT_ALLOWED_DASHBOARD_ROLES,
    DEFAULT_REGISTER_ROLES,
    DEFAULT_SIDEBAR_GROUP_ROLES,
} from './system.service';
import {
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_LOGO_SIZE,
    DEFAULT_SIDEBAR_LOGO_SIZE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
} from '../branding.constants';
import { generateDefaultCuteAvatarPath } from '../../common/utils/cute-avatar.util';

const DEFAULT_SCOPES = [
    { name: 'openid', displayName: 'OpenID', description: 'OpenID Connect subject identifier', claims: ['sub'], isDefault: true },
    { name: 'profile', displayName: 'Profile', description: 'User basic profile data', claims: ['name', 'preferred_username', 'picture', 'given_name', 'family_name'], isDefault: true },
    { name: 'email', displayName: 'Email', description: 'User email address and verification state', claims: ['email', 'email_verified'], isDefault: true },
    { name: 'phone', displayName: 'Phone', description: 'User phone number and verification state', claims: ['phone', 'phone_verified'], isDefault: false },
    { name: 'roles', displayName: 'Roles', description: 'Assigned application and realm roles', claims: ['roles', 'https://angkorgate.com/roles'], isDefault: true },
    { name: 'permissions', displayName: 'Permissions', description: 'Granular RBAC permission codes', claims: ['permissions', 'https://angkorgate.com/permissions'], isDefault: false },
    { name: 'offline_access', displayName: 'Offline Access', description: 'Refresh token for offline/background access', claims: [], isDefault: true },
];

@Injectable()
export class DevBootstrapService {
    private readonly logger = new Logger(DevBootstrapService.name);

    constructor(
        private readonly dataSource: DataSource,
        private readonly config: ConfigService,
    ) { }

    /**
     * Checks database initialization and seeds default IAM resources on first boot.
     */
    async bootstrap(): Promise<void> {
        const dbType = this.config.get<string>('database.type') || (isSqlite() ? 'sqlite' : 'postgres');
        const storage = this.config.get<string>('database.sqliteStorage') || './dev.sqlite';

        // PostgreSQL uses TypeORM migrations for schema, and initial admin onboarding is handled via frontend /setup
        if (dbType === 'postgres') {
            await this.ensureConsoleClientAppSafely();
            await this.cleanupRemovedModulesSafely('postgres');
            this.logger.log('[DevBootstrap] PostgreSQL active: skipping dev bootstrap (schema managed by migrations, admin setup handled via frontend /setup).');
            return;
        }

        const isProd = process.env.NODE_ENV === 'production';
        const createAdminEnv = process.env.CREATE_DEV_ADMIN;
        let shouldCreateAdmin =
            !isProd &&
            createAdminEnv !== 'false' &&
            createAdminEnv !== '0';
        if (isProd && (createAdminEnv === 'true' || createAdminEnv === '1')) {
            this.logger.warn(
                '[DevBootstrap] Refusing CREATE_DEV_ADMIN default-password seeding in production.',
            );
        } else if (createAdminEnv === 'true' || createAdminEnv === '1') {
            shouldCreateAdmin = true;
        }

        // Check if RBAC roles exist
        const roleRepo = this.dataSource.getRepository(Role);
        const rolesCount = await roleRepo.count();

        if (rolesCount === 0) {
            this.logger.log(`[DevBootstrap] Initializing SQLite IAM schema & baseline data (Storage: ${storage}, CreateAdmin: ${shouldCreateAdmin})...`);
            await this.seedRolesAndPermissions();
            await this.seedScopes();
            await this.seedClientApps();
            await this.seedSystemConfig(shouldCreateAdmin);
            if (shouldCreateAdmin) {
                await this.seedDevUsers();
            }
            await this.ensureDefaultTenantSafely();
            this.printBanner(storage, shouldCreateAdmin);
        } else {
            // Ensure first-party console client, clean removed scopes/permissions/tables, migrate legacy CUSTOMER -> GUEST, system config, and dev users
            await this.cleanupRemovedModulesSafely('sqlite');
            await this.migrateCustomerRoleToGuestSafely();
            await this.ensureDeveloperScopedPermissions();
            await this.seedClientApps();
            await this.ensureSystemConfig(shouldCreateAdmin);
            if (shouldCreateAdmin) {
                await this.seedDevUsers();
            }
            await this.ensureDefaultTenantSafely();
        }
    }

    private async ensureDefaultTenantSafely(): Promise<void> {
        try {
            const tenantRepo = this.dataSource.getRepository(Tenant);
            const appRepo = this.dataSource.getRepository(AppSetting);
            let def = await tenantRepo.findOne({ where: { isDefault: true } });
            if (!def) {
                def = await tenantRepo.findOne({ where: { slug: 'default' } });
            }
            if (!def) {
                def = await tenantRepo.save(
                    tenantRepo.create({
                        slug: 'default',
                        name: 'Default Workspace',
                        description:
                            'Primary platform workspace for system applications and administrators.',
                        isDefault: true,
                        isActive: true,
                    }),
                );
            }
            await appRepo
                .createQueryBuilder()
                .update(AppSetting)
                .set({ tenantId: def.id })
                .where('tenantId IS NULL')
                .execute();
        } catch (err) {
            this.logger.debug(
                `[DevBootstrap] Skipping default tenant ensure: ${(err as Error).message}`,
            );
        }
    }

    private async ensureDeveloperScopedPermissions(): Promise<void> {
        try {
            const roleRepo = this.dataSource.getRepository(Role);
            const permRepo = this.dataSource.getRepository(Permission);
            const rpRepo = this.dataSource.getRepository(RolePermission);
            const devRole = await roleRepo.findOne({ where: { code: 'DEVELOPER' } });
            if (!devRole) return;
            const desiredCodes = SEED_ROLE_PERMISSIONS.DEVELOPER || [];
            if (desiredCodes.length === 0) return;
            const perms = await permRepo.find();
            const existingRps = await rpRepo.find({ where: { roleId: devRole.id } });
            const existingPermIds = new Set(existingRps.map((x) => x.permissionId));
            for (const p of perms) {
                if (desiredCodes.includes(p.code) && !existingPermIds.has(p.id)) {
                    await rpRepo.save(rpRepo.create({ roleId: devRole.id, permissionId: p.id }));
                }
            }
        } catch (err) {
            this.logger.debug(
                `[DevBootstrap] Skipping DEVELOPER permission sync: ${(err as Error).message}`,
            );
        }
    }

    private async migrateCustomerRoleToGuestSafely(): Promise<void> {
        try {
            const roleRepo = this.dataSource.getRepository(Role);
            const legacyRole = await roleRepo.findOne({ where: { code: 'CUSTOMER', isSystem: true } });
            const guestRole = await roleRepo.findOne({ where: { code: 'GUEST' } });
            if (legacyRole && !legacyRole.appCode && !guestRole) {
                legacyRole.code = 'GUEST';
                legacyRole.name = 'Guest';
                legacyRole.description = 'Self-service account portal access only';
                await roleRepo.save(legacyRole);
                this.logger.log('[DevBootstrap] Migrated legacy default role CUSTOMER -> GUEST');
            }

            const configRepo = this.dataSource.getRepository(SystemConfig);
            const config = await configRepo.findOne({ where: { id: 'default' } });
            if (config?.defaultRegisterRoles?.includes('CUSTOMER')) {
                config.defaultRegisterRoles = config.defaultRegisterRoles.map((r) =>
                    r === 'CUSTOMER' ? 'GUEST' : r,
                );
                await configRepo.save(config);
            }
        } catch (err) {
            this.logger.debug(
                `[DevBootstrap] Skipping CUSTOMER -> GUEST role migration: ${(err as Error).message}`,
            );
        }
    }

    private async cleanupRemovedModulesSafely(dbType: string): Promise<void> {
        try {
            const scopeRepo = this.dataSource.getRepository(Scope);
            const permRepo = this.dataSource.getRepository(Permission);
            const removedScopes = ['erp:customer', 'hr:employee'];
            const removedResources = ['customer', 'employee'];

            if (typeof this.dataSource.query === 'function') {
                await this.dataSource.query(
                    `DELETE FROM app_scopes WHERE scope_id IN (SELECT id FROM scopes WHERE name IN ('erp:customer', 'hr:employee'))`,
                ).catch(() => undefined);
                await this.dataSource.query(
                    `DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE resource IN ('customer', 'employee'))`,
                ).catch(() => undefined);
                await this.dataSource.query(
                    `DELETE FROM user_permission_overrides WHERE permission_id IN (SELECT id FROM permissions WHERE resource IN ('customer', 'employee'))`,
                ).catch(() => undefined);

                if (dbType === 'sqlite') {
                    for (const table of REMOVED_HR_TABLES) {
                        await this.dataSource.query(`DROP TABLE IF EXISTS ${table}`).catch(() => undefined);
                    }
                }
            }

            if (typeof scopeRepo.delete === 'function') {
                for (const scopeName of removedScopes) {
                    await scopeRepo.delete({ name: scopeName });
                }
            }
            if (typeof permRepo.delete === 'function') {
                for (const resource of removedResources) {
                    await permRepo.delete({ resource });
                }
            }

            const configRepo = this.dataSource.getRepository(SystemConfig);
            const config = await configRepo.findOne({ where: { id: 'default' } });
            let configChanged = false;
            if (config && config.enableErpHrModules) {
                config.enableErpHrModules = false;
                configChanged = true;
            }

            // Remove legacy HR/ERP global system roles (MANAGER, HR, ACCOUNTING, RECEPTIONIST)
            const removedRoleSet = new Set<string>(REMOVED_LEGACY_ROLES);
            const legacyRoleListSql = REMOVED_LEGACY_ROLES.map((r) => `'${r}'`).join(', ');
            const isSystemTrue = dbType === 'sqlite' ? '1' : 'TRUE';
            if (typeof this.dataSource.query === 'function') {
                await this.dataSource.query(
                    `DELETE FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE code IN (${legacyRoleListSql}) AND app_code IS NULL AND is_system = ${isSystemTrue})`,
                ).catch(() => undefined);
                await this.dataSource.query(
                    `DELETE FROM user_roles WHERE role_id IN (SELECT id FROM roles WHERE code IN (${legacyRoleListSql}) AND app_code IS NULL AND is_system = ${isSystemTrue})`,
                ).catch(() => undefined);
                await this.dataSource.query(
                    `DELETE FROM roles WHERE code IN (${legacyRoleListSql}) AND app_code IS NULL AND is_system = ${isSystemTrue}`,
                ).catch(() => undefined);
            }

            if (config?.allowedDashboardRoles?.length) {
                const filtered = config.allowedDashboardRoles.filter(
                    (r) => !removedRoleSet.has(r.trim().toUpperCase()),
                );
                if (filtered.length !== config.allowedDashboardRoles.length) {
                    config.allowedDashboardRoles = filtered;
                    configChanged = true;
                }
            }

            if (config?.sidebarGroupRoles && typeof config.sidebarGroupRoles === 'object') {
                const nextGroups: Record<string, string[]> = {};
                let groupChanged = false;
                for (const [groupKey, roles] of Object.entries(config.sidebarGroupRoles)) {
                    if (groupKey === 'hr') {
                        groupChanged = true;
                        continue;
                    }
                    if (Array.isArray(roles)) {
                        const cleaned = roles.filter(
                            (r) =>
                                typeof r === 'string' &&
                                !removedRoleSet.has(r.trim().toUpperCase()),
                        );
                        if (cleaned.length !== roles.length) groupChanged = true;
                        if (cleaned.length > 0) nextGroups[groupKey] = cleaned;
                    }
                }
                if (groupChanged) {
                    config.sidebarGroupRoles = nextGroups;
                    configChanged = true;
                }
            }

            if (config && configChanged) {
                await configRepo.save(config);
            }
        } catch (err) {
            this.logger.debug(
                `[DevBootstrap] Skipping legacy module metadata cleanup: ${(err as Error).message}`,
            );
        }
    }

    private async seedRolesAndPermissions(): Promise<void> {
        const roleRepo = this.dataSource.getRepository(Role);
        const permRepo = this.dataSource.getRepository(Permission);
        const rpRepo = this.dataSource.getRepository(RolePermission);

        // 1. Roles
        const roleMap = new Map<string, Role>();
        for (const r of SEED_ROLES) {
            let role = await roleRepo.findOne({ where: { code: r.code } });
            if (!role) {
                role = await roleRepo.save(roleRepo.create(r));
            }
            roleMap.set(r.code, role);
        }

        // 2. Permissions
        const permMap = new Map<string, Permission>();
        for (const p of SEED_PERMISSIONS) {
            let perm = await permRepo.findOne({ where: { code: p.code } });
            if (!perm) {
                perm = await permRepo.save(permRepo.create({
                    ...p,
                    description: `${p.action} ${p.resource}`,
                }));
            }
            permMap.set(p.code, perm);
        }

        // 3. Role-Permission mappings
        for (const [roleCode, permCodes] of Object.entries(SEED_ROLE_PERMISSIONS)) {
            const role = roleMap.get(roleCode);
            if (!role) continue;

            for (const permCode of permCodes) {
                const perm = permMap.get(permCode);
                if (!perm) continue;

                const exists = await rpRepo.findOne({
                    where: { roleId: role.id, permissionId: perm.id },
                });
                if (!exists) {
                    await rpRepo.save(rpRepo.create({
                        roleId: role.id,
                        permissionId: perm.id,
                    }));
                }
            }
        }
    }

    private async seedScopes(): Promise<Scope[]> {
        const scopeRepo = this.dataSource.getRepository(Scope);
        const seededScopes: Scope[] = [];

        for (const s of DEFAULT_SCOPES) {
            let scope = await scopeRepo.findOne({ where: { name: s.name } });
            if (!scope) {
                scope = await scopeRepo.save(scopeRepo.create(s));
            }
            seededScopes.push(scope);
        }
        return seededScopes;
    }

    private getBootstrapOrigins(): string[] {
        const defaults =
            process.env.NODE_ENV === 'production'
                ? []
                : [
                      'http://localhost:8080',
                      'http://127.0.0.1:8080',
                      'http://localhost:4000',
                      'http://localhost:3000',
                      'http://localhost:5173',
                  ];
        const configured = [
            this.config.get<string>('CONSOLE_URL'),
            this.config.get<string>('SIGNIN_URL'),
            this.config.get<string>('PROFILE_URL'),
            this.config.get<string>('PUBLIC_CORE_URL'),
            this.config.get<string>('APP_WEB_URL'),
            this.config.get<string>('AG_PUBLIC_URL'),
        ]
            .map((v) => v?.trim().replace(/\/+$/, ''))
            .filter((v): v is string => Boolean(v && v.startsWith('http')));

        return Array.from(new Set([...configured, ...defaults]));
    }

    private mergeUnique(existing: string[] | null | undefined, extras: string[]): { merged: string[]; changed: boolean } {
        const list = [...(existing || [])];
        let changed = false;
        for (const item of extras) {
            if (!list.includes(item)) {
                list.push(item);
                changed = true;
            }
        }
        return { merged: list, changed };
    }

    private async ensureConsoleClientAppSafely(): Promise<void> {
        try {
            await this.ensureConsoleClientApp();
        } catch (err) {
            this.logger.debug(
                `[DevBootstrap] Skipping console OIDC client ensure before migrations: ${(err as Error).message}`,
            );
        }
    }

    private async ensureConsoleClientApp(): Promise<void> {
        const appRepo = this.dataSource.getRepository(AppSetting);
        const scopeRepo = this.dataSource.getRepository(Scope);
        const defaultScopes = await scopeRepo.find({ where: { isDefault: true } });
        const origins = this.getBootstrapOrigins();
        const defaultCallbacks = origins.map((o) => `${o}/callback`);
        const consoleAuthCallbacks = origins.map((o) => `${o}/auth/callback`);

        const consoleRedirects = Array.from(
            new Set([...consoleAuthCallbacks, ...defaultCallbacks]),
        );

        let consoleApp = await appRepo.findOne({ where: { appCode: 'angkorgate-console' } });
        if (!consoleApp) {
            consoleApp = appRepo.create({
                appCode: 'angkorgate-console',
                name: 'AngkorGate Admin Console',
                description: 'Single Page Application (SPA) administration console',
                clientSecret: null,
                isPublicClient: true,
                standardFlowEnabled: true,
                directAccessGrantsEnabled: false,
                serviceAccountsEnabled: false,
                requirePkce: true,
                validRedirectUris: consoleRedirects,
                validPostLogoutRedirectUris: origins,
                webOrigins: origins,
                allowedScopes: defaultScopes,
            });
            await appRepo.save(consoleApp);
        } else {
            const redirects = this.mergeUnique(consoleApp.validRedirectUris, consoleRedirects);
            const postLogout = this.mergeUnique(consoleApp.validPostLogoutRedirectUris, origins);
            const webOrigins = this.mergeUnique(consoleApp.webOrigins, origins);
            if (redirects.changed || postLogout.changed || webOrigins.changed) {
                consoleApp.validRedirectUris = redirects.merged;
                consoleApp.validPostLogoutRedirectUris = postLogout.merged;
                consoleApp.webOrigins = webOrigins.merged;
                await appRepo.save(consoleApp);
            }
        }
    }

    private async seedClientApps(): Promise<void> {
        await this.ensureConsoleClientApp();

        // Demo clients are opt-in only so clean installs start with just the Admin Console client.
        if (process.env.SEED_DEMO_APPS !== 'true') {
            return;
        }

        const appRepo = this.dataSource.getRepository(AppSetting);
        const scopeRepo = this.dataSource.getRepository(Scope);
        const defaultScopes = await scopeRepo.find({ where: { isDefault: true } });
        const origins = this.getBootstrapOrigins();
        const defaultCallbacks = origins.map((o) => `${o}/callback`);

        let demoApp = await appRepo.findOne({ where: { appCode: 'demo-app' } });
        if (!demoApp) {
            demoApp = appRepo.create({
                appCode: 'demo-app',
                name: 'OIDC Debugger Demo App',
                description: 'Public OIDC client for OIDC Debugger verification and development',
                clientSecret: null,
                isPublicClient: true,
                standardFlowEnabled: true,
                directAccessGrantsEnabled: false,
                serviceAccountsEnabled: false,
                requirePkce: false,
                validRedirectUris: [
                    'https://oidcdebugger.com/debug',
                    'http://localhost:3001/callback',
                    ...defaultCallbacks,
                ],
                validPostLogoutRedirectUris: ['https://oidcdebugger.com', 'http://localhost:3001', ...origins],
                webOrigins: ['https://oidcdebugger.com', 'http://localhost:3001', ...origins],
                allowedScopes: defaultScopes,
            });
            await appRepo.save(demoApp);
        }
    }

    private async seedSystemConfig(isInitialized: boolean): Promise<void> {
        const configRepo = this.dataSource.getRepository(SystemConfig);
        let config = await configRepo.findOne({ where: { id: 'default' } });
        if (!config) {
            config = configRepo.create({
                id: 'default',
                appName: 'AngkorGate',
                appDescription: 'Open-Source Identity & Access Management',
                organizationName: 'AngkorGate IAM',
                allowedDashboardRoles: DEFAULT_ALLOWED_DASHBOARD_ROLES,
                allowSelfRegistration: true,
                requireEmailVerificationOnRegister: true,
                defaultRegisterRoles: DEFAULT_REGISTER_ROLES,
                enableErpHrModules: false,
                sidebarGroupRoles: DEFAULT_SIDEBAR_GROUP_ROLES,
                logoSize: DEFAULT_LOGO_SIZE,
                sidebarLogoSize: DEFAULT_SIDEBAR_LOGO_SIZE,
                loginTemplate: DEFAULT_LOGIN_TEMPLATE,
                loginCustomization: null,
                uiTheme: DEFAULT_UI_THEME,
                uiFont: DEFAULT_UI_FONT,
                uiMonoFont: DEFAULT_UI_MONO_FONT,
                colorMode: DEFAULT_COLOR_MODE,
                isInitialized,
            });
            await configRepo.save(config);
        } else if (isInitialized && !config.isInitialized) {
            config.isInitialized = true;
            await configRepo.save(config);
        }
    }

    private async ensureSystemConfig(isInitialized: boolean): Promise<void> {
        const configRepo = this.dataSource.getRepository(SystemConfig);
        const config = await configRepo.findOne({ where: { id: 'default' } });
        if (!config) {
            await this.seedSystemConfig(isInitialized);
        }
    }

    private getDevUserEmail(roleCode: string): string {
        if (roleCode === 'ADMIN') {
            return (process.env.ADMIN_EMAIL || 'admin@angkorgate.local').toLowerCase().trim();
        }
        return `${roleCode.toLowerCase().replace(/_/g, '-')}@angkorgate.local`;
    }

    private async seedDevUsers(): Promise<void> {
        const userRepo = this.dataSource.getRepository(User);
        const roleRepo = this.dataSource.getRepository(Role);
        const userRoleRepo = this.dataSource.getRepository(UserRole);

        const rawPassword = process.env.ADMIN_PASSWORD || 'admin1234';
        let passwordHash: string | null = null;

        for (const r of SEED_ROLES) {
            const email = this.getDevUserEmail(r.code);
            let user = await userRepo.findOne({ where: { email } });

            if (!user) {
                if (!passwordHash) {
                    passwordHash = await bcrypt.hash(rawPassword, 10);
                }
                user = await userRepo.save(userRepo.create({
                    email,
                    avatarUrl: generateDefaultCuteAvatarPath(),
                    passwordHash,
                    isActive: true,
                    isEmailVerified: true,
                }));
                this.logger.log(`[DevBootstrap] Created dev user for ${r.code}: ${email}`);
            } else if (!user.avatarUrl) {
                user.avatarUrl = generateDefaultCuteAvatarPath();
                await userRepo.save(user);
            }

            const role = await roleRepo.findOne({ where: { code: r.code } });
            if (role) {
                const assigned = await userRoleRepo.findOne({
                    where: { userId: user.id, roleId: role.id },
                });
                if (!assigned) {
                    await userRoleRepo.save(userRoleRepo.create({
                        userId: user.id,
                        roleId: role.id,
                    }));
                }
            }
        }
    }

    private printBanner(storage: string, shouldCreateAdmin: boolean): void {
        const port = this.config.get<number>('PORT') || 8080;
        const email = process.env.ADMIN_EMAIL || 'admin@angkorgate.local';
        const password = process.env.ADMIN_PASSWORD || 'admin1234';

        const W = 69;
        const bar = '═'.repeat(W);
        const cyan = '\x1b[36m';
        const reset = '\x1b[0m';
        const bold = '\x1b[1m';
        const yellow = '\x1b[33m';
        const green = '\x1b[32m';
        const blue = '\x1b[34m';

        let adminLine: string;
        let setupLine = '';

        if (shouldCreateAdmin) {
            const credsText = `${email} (${password})`;
            const pad = Math.max(0, W - 15 - credsText.length);
            adminLine = `${cyan}║  👤 Dev Admin: ${green}${email}${cyan} (${yellow}${password}${cyan})${' '.repeat(pad)}║${reset}`;
            const rolesHint = `All ${SEED_ROLES.length} role accounts seeded (password: ${password})`;
            const rolesPad = Math.max(0, W - 18 - rolesHint.length);
            setupLine = `\n${cyan}║  👥 Dev Roles: ${green}${rolesHint}${cyan}${' '.repeat(rolesPad)}║${reset}`;
        } else {
            const text = 'Pending Setup (Open Frontend to setup)';
            const pad = Math.max(0, W - 15 - text.length);
            adminLine = `${cyan}║  👤 Dev Admin: ${yellow}${text}${cyan}${' '.repeat(pad)}║${reset}`;

            const hint = 'http://localhost:4000/setup';
            const hintPad = Math.max(0, W - 23 - hint.length);
            setupLine = `\n${cyan}║  👉 ${bold}First-time Setup:${reset} ${green}${hint}${cyan}${' '.repeat(hintPad)}║${reset}`;
        }

        const storagePad = Math.max(0, W - 13 - storage.length);
        const oidc = `http://localhost:${port}/oidc`;
        const oidcPad = Math.max(0, W - 19 - oidc.length);
        const swagger = `http://localhost:${port}/api`;
        const swaggerPad = Math.max(0, W - 19 - swagger.length);

        console.log(`
${cyan}╔${bar}╗
║  🚀 ${bold}AngkorGate IAM Core (Dev Mode - SQLite)${reset}${cyan}${' '.repeat(W - 43)}║
║  📁 Storage: ${yellow}${storage}${cyan}${' '.repeat(storagePad)}║
${adminLine}${setupLine}
║  🔑 OIDC Provider: ${blue}${oidc}${cyan}${' '.repeat(oidcPad)}║
║  📖 Swagger API:   ${blue}${swagger}${cyan}${' '.repeat(swaggerPad)}║
╚${bar}╝${reset}
`);
    }
}
