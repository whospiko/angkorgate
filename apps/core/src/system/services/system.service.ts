import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { SystemConfig } from '../entities/system-config.entity';
import { SetupStatusResponseDto } from '../dto/setup-status-response.dto';
import { InitialSetupDto } from '../dto/initial-setup.dto';
import { UpdateBrandingDto } from '../dto/update-branding.dto';
import { BrandingResponseDto } from '../dto/branding-response.dto';
import {
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_LOGO_SIZE,
    DEFAULT_SIDEBAR_LOGO_SIZE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
    normalizeLogoSize,
    normalizeSidebarLogoSize,
} from '../branding.constants';
import { sanitizeLoginCustomizationMap } from '../login-customization';
import { UsersService } from '../../users/services/users.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { AuthService, LoginContext } from '../../auth/services/auth.service';
import { AuditService } from '../../audit/services/audit.service';
import { User } from '../../users/entities/user.entity';
import { UserRole } from '../../rbac/entities/user-role.entity';
import { Role } from '../../rbac/entities/role.entity';
import { generateDefaultCuteAvatarPath } from '../../common/utils/cute-avatar.util';
import { isSqlite } from '../../common/utils/db-types.util';

const BCRYPT_ROUNDS = 12;

export const DEFAULT_ALLOWED_DASHBOARD_ROLES: string[] = [
    'SUPER_ADMIN',
    'ADMIN',
    'DEVELOPER',
    'MANAGER',
    'HR',
    'ACCOUNTING',
    'RECEPTIONIST',
];

export const DEFAULT_REGISTER_ROLES: string[] = ['GUEST'];

export const DEFAULT_SIDEBAR_GROUP_ROLES: Record<string, string[]> = {
    identity: ['SUPER_ADMIN', 'ADMIN', 'DEVELOPER', 'MANAGER'],
    directory: ['SUPER_ADMIN', 'ADMIN', 'DEVELOPER', 'MANAGER', 'HR', 'ACCOUNTING', 'RECEPTIONIST'],
    operations: ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'ACCOUNTING'],
    hr: ['SUPER_ADMIN', 'ADMIN', 'DEVELOPER', 'MANAGER', 'HR'],
    api: ['SUPER_ADMIN', 'ADMIN', 'DEVELOPER'],
};

@Injectable()
export class SystemService {
    private readonly logger = new Logger(SystemService.name);

    constructor(
        @InjectRepository(SystemConfig)
        private readonly configRepo: Repository<SystemConfig>,
        private readonly usersService: UsersService,
        private readonly rbacService: RbacService,
        private readonly authService: AuthService,
        private readonly auditService: AuditService,
        private readonly dataSource: DataSource,
    ) { }

    /**
     * Retrieves or lazily creates the default singleton system configuration.
     */
    async getOrCreateConfig(): Promise<SystemConfig> {
        let config = await this.configRepo.findOne({ where: { id: 'default' } });
        if (!config) {
            config = this.configRepo.create({
                id: 'default',
                isInitialized: false,
                appName: 'AngkorGate',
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
            });
            await this.configRepo.save(config);
        } else {
            let dirty = false;
            if (!config.allowedDashboardRoles || config.allowedDashboardRoles.length === 0) {
                config.allowedDashboardRoles = DEFAULT_ALLOWED_DASHBOARD_ROLES;
                dirty = true;
            }
            if (!config.defaultRegisterRoles || config.defaultRegisterRoles.length === 0) {
                config.defaultRegisterRoles = DEFAULT_REGISTER_ROLES;
                dirty = true;
            }
            if (dirty) {
                await this.configRepo.save(config);
            }
        }
        return config;
    }

    /**
     * Checks whether initial setup is completed and whether an admin exists.
     */
    async getSetupStatus(): Promise<SetupStatusResponseDto> {
        const config = await this.getOrCreateConfig();

        // Check if at least one ADMIN exists
        const adminCount = await this.dataSource
            .getRepository(UserRole)
            .createQueryBuilder('ur')
            .innerJoin('roles', 'r', 'r.id = ur.role_id')
            .where('r.code = :code', { code: 'ADMIN' })
            .getCount();

        const isInitialized = config.isInitialized || adminCount > 0;

        return {
            isInitialized,
            requiresAdmin: adminCount === 0,
            appName: config.appName,
            logoUrl: config.logoUrl ?? null,
            logoSize: normalizeLogoSize(config.logoSize),
            sidebarLogoSize: normalizeSidebarLogoSize(config.sidebarLogoSize),
            setupMode: false,
        };
    }

    /**
     * Executes the initial setup: creates root Super Admin and saves brand settings.
     * Permanently locks initial setup afterwards.
     */
    async executeInitialSetup(
        dto: InitialSetupDto,
        ctx: LoginContext = {},
    ): Promise<{
        success: boolean;
        message: string;
        user: { id: string; email: string | null; roles: string[] };
        tokens: any;
        branding: BrandingResponseDto;
    }> {
        const status = await this.getSetupStatus();
        if (status.isInitialized) {
            throw new ForbiddenException(
                'System setup has already been completed. This endpoint is permanently locked.',
            );
        }

        // Verify ADMIN role exists in system
        const adminRole = await this.dataSource
            .getRepository(Role)
            .findOne({ where: { code: 'ADMIN' } });
        if (!adminRole) {
            throw new NotFoundException(
                'System ADMIN role not found. Ensure database migrations have run.',
            );
        }

        const passwordHash = await bcrypt.hash(dto.adminPassword, BCRYPT_ROUNDS);

        const qr = this.dataSource.createQueryRunner();
        await qr.connect();
        await qr.startTransaction();

        let createdUser: User;
        let updatedConfig: SystemConfig;

        try {
            // 0. Lock singleton system_configs row inside transaction to prevent concurrent setup races
            const configRepo = qr.manager.getRepository(SystemConfig);
            let config = await configRepo.findOne({
                where: { id: 'default' },
                ...(isSqlite() ? {} : { lock: { mode: 'pessimistic_write' } }),
            });
            if (config?.isInitialized) {
                throw new ForbiddenException(
                    'System setup has already been completed. This endpoint is permanently locked.',
                );
            }

            const userRoleRepo = qr.manager.getRepository(UserRole);
            if (typeof userRoleRepo.createQueryBuilder === 'function') {
                const txAdminCount = await userRoleRepo
                    .createQueryBuilder('ur')
                    .innerJoin('roles', 'r', 'r.id = ur.role_id')
                    .where('r.code = :code', { code: 'ADMIN' })
                    .getCount();
                if (txAdminCount > 0) {
                    throw new ForbiddenException(
                        'System setup has already been completed. This endpoint is permanently locked.',
                    );
                }
            }

            // 1. Create root Super Admin user
            const userRepo = qr.manager.getRepository(User);
            const user = userRepo.create({
                email: dto.adminEmail.toLowerCase().trim(),
                phone: dto.adminPhone ?? null,
                avatarUrl: generateDefaultCuteAvatarPath(),
                passwordHash,
                isActive: true,
                isEmailVerified: true,
                isPhoneVerified: Boolean(dto.adminPhone),
                mustChangePassword: false,
            });
            createdUser = await userRepo.save(user);

            // 2. Assign ADMIN role
            const userRole = userRoleRepo.create({
                userId: createdUser.id,
                roleId: adminRole.id,
                assignedBy: createdUser.id,
            });
            await userRoleRepo.save(userRole);

            // 3. Update system config & branding
            if (!config) {
                config = configRepo.create({ id: 'default' });
            }

            config.isInitialized = true;
            config.appName = dto.appName.trim();
            if (dto.appDescription !== undefined) config.appDescription = dto.appDescription;
            if (dto.logoUrl !== undefined) config.logoUrl = dto.logoUrl;
            if (dto.logoSize !== undefined) config.logoSize = dto.logoSize;
            if (dto.sidebarLogoSize !== undefined) config.sidebarLogoSize = dto.sidebarLogoSize;
            if (dto.faviconUrl !== undefined) config.faviconUrl = dto.faviconUrl;
            if (dto.organizationName !== undefined) config.organizationName = dto.organizationName;
            if (dto.supportEmail !== undefined) config.supportEmail = dto.supportEmail;
            if (dto.footerText !== undefined) config.footerText = dto.footerText;

            updatedConfig = await configRepo.save(config);

            await qr.commitTransaction();
        } catch (error) {
            await qr.rollbackTransaction();
            this.logger.error('Initial setup failed:', error);
            throw error;
        } finally {
            await qr.release();
        }

        // Issue auth tokens so admin is immediately signed in
        const tokens = await this.authService.issueTokensForUser(
            createdUser.id,
            createdUser.email,
            createdUser.phone,
            ctx,
        );

        // Audit setup completion
        void this.auditService.log({
            action: 'system.setup.completed',
            entity: 'system',
            entityId: null,
            actorId: createdUser.id,
            newValue: {
                adminEmail: createdUser.email,
                appName: updatedConfig.appName,
                isInitialized: true,
            },
        });

        return {
            success: true,
            message: 'AngkorGate initial setup completed successfully.',
            user: {
                id: createdUser.id,
                email: createdUser.email,
                roles: ['ADMIN'],
            },
            tokens,
            branding: BrandingResponseDto.fromEntity(updatedConfig),
        };
    }

    /**
     * Gets public branding details.
     */
    async getBranding(): Promise<BrandingResponseDto> {
        const config = await this.getOrCreateConfig();
        return BrandingResponseDto.fromEntity(config);
    }

    /**
     * Updates branding / content management settings.
     */
    async updateBranding(
        dto: UpdateBrandingDto,
        actorId?: string,
    ): Promise<BrandingResponseDto> {
        const config = await this.getOrCreateConfig();
        const oldValue = { ...config };

        if (dto.appName !== undefined) config.appName = dto.appName.trim();
        if (dto.appDescription !== undefined) config.appDescription = dto.appDescription;
        if (dto.logoUrl !== undefined) config.logoUrl = dto.logoUrl;
        if (dto.logoSize !== undefined) config.logoSize = dto.logoSize;
        if (dto.sidebarLogoSize !== undefined) config.sidebarLogoSize = dto.sidebarLogoSize;
        if (dto.faviconUrl !== undefined) config.faviconUrl = dto.faviconUrl;
        if (dto.organizationName !== undefined) config.organizationName = dto.organizationName;
        if (dto.supportEmail !== undefined) config.supportEmail = dto.supportEmail;
        if (dto.footerText !== undefined) config.footerText = dto.footerText;
        if (dto.allowedDashboardRoles !== undefined) {
            const sanitized = Array.isArray(dto.allowedDashboardRoles)
                ? Array.from(new Set(dto.allowedDashboardRoles.map((r) => r.trim().toUpperCase()).filter(Boolean)))
                : [];
            config.allowedDashboardRoles = sanitized.length > 0 ? sanitized : ['ADMIN'];
        }
        if (dto.allowSelfRegistration !== undefined) {
            config.allowSelfRegistration = dto.allowSelfRegistration;
        }
        if (dto.requireEmailVerificationOnRegister !== undefined) {
            config.requireEmailVerificationOnRegister = dto.requireEmailVerificationOnRegister;
        }
        if (dto.defaultRegisterRoles !== undefined) {
            const cleaned = Array.isArray(dto.defaultRegisterRoles)
                ? Array.from(new Set(dto.defaultRegisterRoles.map((r) => r.trim()).filter(Boolean)))
                : [];
            if (cleaned.length > 0 && typeof this.rbacService?.findAllRoles === 'function') {
                const allRoles = await this.rbacService.findAllRoles();
                const validCodes = new Set(allRoles.map((r) => r.code));
                const unknown = cleaned.filter((c) => !validCodes.has(c));
                if (unknown.length > 0) {
                    throw new BadRequestException(
                        `Unknown default register role(s): ${unknown.join(', ')}`,
                    );
                }
            }
            config.defaultRegisterRoles = cleaned.length > 0 ? cleaned : DEFAULT_REGISTER_ROLES;
        }
        if (dto.enableErpHrModules !== undefined) {
            config.enableErpHrModules = dto.enableErpHrModules;
        }
        if (dto.sidebarGroupRoles !== undefined) {
            const sanitizedMap: Record<string, string[]> = {};
            for (const [groupKey, roles] of Object.entries(dto.sidebarGroupRoles || {})) {
                const key = groupKey.trim();
                if (!key || !Array.isArray(roles)) continue;
                const cleanRoles = Array.from(
                    new Set(roles.map((r) => String(r).trim().toUpperCase()).filter(Boolean)),
                );
                if (cleanRoles.length > 0) {
                    sanitizedMap[key] = cleanRoles;
                }
            }
            config.sidebarGroupRoles = sanitizedMap;
        }
        if (dto.loginTemplate !== undefined) {
            config.loginTemplate = dto.loginTemplate;
        }
        if (dto.loginCustomization !== undefined) {
            config.loginCustomization = sanitizeLoginCustomizationMap(
                dto.loginCustomization,
            );
        }
        if (dto.uiTheme !== undefined) {
            config.uiTheme = dto.uiTheme;
        }
        if (dto.uiFont !== undefined) {
            config.uiFont = dto.uiFont;
        }
        if (dto.uiMonoFont !== undefined) {
            config.uiMonoFont = dto.uiMonoFont;
        }
        if (dto.colorMode !== undefined) {
            config.colorMode = dto.colorMode;
        }

        const saved = await this.configRepo.save(config);

        void this.auditService.log({
            action: 'system.branding.updated',
            entity: 'system',
            entityId: null,
            actorId: actorId ?? null,
            oldValue: { ...oldValue } as Record<string, unknown>,
            newValue: { ...saved } as Record<string, unknown>,
        });

        return BrandingResponseDto.fromEntity(saved);
    }
}
