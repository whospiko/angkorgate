import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { timingSafeEqual } from 'crypto';
import { Not, Repository } from 'typeorm';
import { AppSetting, type AppRbacMode } from './entities/app-setting.entity';
import { CreateAppDto } from './dto/create-app.dto';
import { UpdateAppSettingsDto } from './dto/update-app-settings.dto';
import { CacheService } from '../cache/cache.service';
import { generateHexSecret } from '../common/utils/crypto.util';
import { ScopesService } from '../scopes/services/scopes.service';
import { RbacService } from '../rbac/services/rbac.service';
import type { ActorRequestContext } from '../tenants/decorators/actor-scope.decorator';
import { TenantScopeService, type ResolvedActorScope } from '../tenants/tenant-scope.service';
import {
    AppUsersResponseDto,
    AssignAppUserResultDto,
    UserAppAccessService,
} from './user-app-access.service';

@Injectable()
export class AppsService {
    constructor(
        @InjectRepository(AppSetting)
        private readonly repo: Repository<AppSetting>,
        private readonly scopesService: ScopesService,
        @Optional()
        private readonly cache?: CacheService,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
        @Optional()
        private readonly rbac?: RbacService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async resolveActorScope(actor?: ActorRequestContext): Promise<ResolvedActorScope | null> {
        if (!actor || !this.tenantScope) return null;
        return this.tenantScope.resolveScope(actor);
    }

    async findAll(actor?: ActorRequestContext): Promise<AppSetting[]> {
        const scope = await this.resolveActorScope(actor);
        if (!scope || (scope.isPlatformAdmin && !scope.tenant)) {
            return this.repo.find({
                relations: { allowedScopes: true },
                order: { appCode: 'ASC' },
            });
        }

        if (scope.isPlatformAdmin && scope.tenant) {
            return this.repo.find({
                where: { tenantId: scope.tenant.id },
                relations: { allowedScopes: true },
                order: { appCode: 'ASC' },
            });
        }

        if (scope.tenant) {
            const where = scope.canManageTenantAll
                ? { tenantId: scope.tenant.id, appCode: Not('angkorgate-console') }
                : { tenantId: scope.tenant.id, ownerUserId: scope.userId, appCode: Not('angkorgate-console') };
            return this.repo.find({
                where,
                relations: { allowedScopes: true },
                order: { appCode: 'ASC' },
            });
        }

        return this.repo.find({
            where: { ownerUserId: scope.userId, appCode: Not('angkorgate-console') },
            relations: { allowedScopes: true },
            order: { appCode: 'ASC' },
        });
    }

    async findByCode(code: string): Promise<AppSetting | null> {
        const fetcher = () =>
            this.repo.findOne({
                where: { appCode: code },
                relations: { allowedScopes: true },
            });
        if (this.cache) {
            return this.cache.wrap(`apps:${code}`, fetcher, 600);
        }
        return fetcher();
    }

    async findByCodeOrFail(code: string, actor?: ActorRequestContext): Promise<AppSetting> {
        const a = await this.findByCode(code);
        if (!a) throw new NotFoundException(`App ${code} not found`);
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            this.tenantScope.assertAppAccess(scope, a);
        }
        return a;
    }

    async getRbacMode(code: string): Promise<AppRbacMode> {
        const app = await this.findByCode(code);
        return app?.rbacMode === 'CENTRALIZED' ? 'CENTRALIZED' : 'APP_LOCAL';
    }

    private async ensurePermissionsScopeForCentralized(
        scopes: AppSetting['allowedScopes'],
        rbacMode: AppRbacMode,
    ): Promise<AppSetting['allowedScopes']> {
        if (rbacMode !== 'CENTRALIZED' || typeof this.scopesService.findByName !== 'function') {
            return scopes;
        }
        const alreadyHas = scopes.some((s) => s.name === 'permissions');
        if (alreadyHas) return scopes;
        const permScope = await this.scopesService.findByName('permissions');
        return permScope ? [...scopes, permScope] : scopes;
    }

    private async normalizeAndValidateRegisterRoles(
        roles: string[] | undefined,
    ): Promise<string[]> {
        if (!roles || roles.length === 0) return [];
        const cleaned = Array.from(
            new Set(roles.map((r) => String(r).trim()).filter(Boolean)),
        );
        if (cleaned.length === 0) return [];
        if (typeof this.rbac?.findAllRoles === 'function') {
            const allRoles = await this.rbac.findAllRoles();
            const existingCodes = new Set(allRoles.map((r) => r.code));
            const unknown = cleaned.filter((c) => !existingCodes.has(c));
            if (unknown.length > 0) {
                throw new BadRequestException(
                    `Unknown default register role(s): ${unknown.join(', ')}`,
                );
            }
        }
        return cleaned;
    }

    async create(dto: CreateAppDto, actor?: ActorRequestContext): Promise<AppSetting> {
        const scope = await this.resolveActorScope(actor);
        const isPublic = dto.isPublicClient ?? false;
        let clientSecret: string | null = null;
        if (!isPublic) {
            clientSecret = dto.clientSecret || generateHexSecret(32);
        }

        // Synchronize redirect URIs
        const redirectUris =
            dto.validRedirectUris && dto.validRedirectUris.length > 0
                ? dto.validRedirectUris
                : dto.allowedRedirectUrls || ['http://localhost:5173/callback'];

        const rbacMode: AppRbacMode = dto.rbacMode ?? 'APP_LOCAL';
        const defaultRegisterRoles = await this.normalizeAndValidateRegisterRoles(
            dto.defaultRegisterRoles,
        );
        if (scope && this.tenantScope && defaultRegisterRoles.length > 0) {
            this.tenantScope.assertRoleAssignableByActor(scope, defaultRegisterRoles);
        }
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;
        const ownerUserId = scope?.userId || null;

        // Resolve scopes: use explicitly provided scopeIds or default system scopes
        let scopes = [];
        if (dto.scopeIds && dto.scopeIds.length > 0) {
            scopes = await this.scopesService.findByIds(dto.scopeIds);
        } else {
            scopes = await this.scopesService.findDefaultScopes();
        }
        scopes = await this.ensurePermissionsScopeForCentralized(scopes, rbacMode);

        const app = this.repo.create({
            appCode: dto.appCode,
            name: dto.name,
            description: dto.description ?? null,
            tenantId,
            ownerUserId,
            clientSecret: clientSecret,
            rootUrl: dto.rootUrl ?? null,
            homeUrl: dto.homeUrl ?? null,
            validRedirectUris: redirectUris,
            allowedRedirectUrls: redirectUris,
            validPostLogoutRedirectUris: dto.validPostLogoutRedirectUris ?? [],
            webOrigins: dto.webOrigins ?? [],
            standardFlowEnabled: dto.standardFlowEnabled ?? true,
            implicitFlowEnabled: dto.implicitFlowEnabled ?? false,
            directAccessGrantsEnabled: dto.directAccessGrantsEnabled ?? false,
            serviceAccountsEnabled: dto.serviceAccountsEnabled ?? false,
            requirePkce: dto.requirePkce ?? true,
            isPublicClient: isPublic,
            requireAppAssignment: dto.requireAppAssignment ?? false,
            rbacMode,
            oauthEnabled: dto.oauthEnabled ?? false,
            enabledProviders: dto.enabledProviders ?? [],
            passwordLoginEnabled: dto.passwordLoginEnabled ?? true,
            registrationEnabled: dto.registrationEnabled ?? true,
            emailVerificationRequired: dto.emailVerificationRequired ?? true,
            defaultRegisterRoles,
            autoAssignOnRegister: dto.autoAssignOnRegister ?? true,
            allowedScopes: scopes,
        });

        const saved = await this.repo.save(app);
        if (saved.appCode) {
            await this.cache?.del(`apps:${saved.appCode}`);
        }
        return this.findByCodeOrFail(saved.appCode, actor);
    }

    async update(code: string, dto: UpdateAppSettingsDto, actor?: ActorRequestContext): Promise<AppSetting> {
        const scope = await this.resolveActorScope(actor);
        const app = await this.findByCodeOrFail(code, actor);

        // Handle Public vs Confidential transition
        if (dto.isPublicClient !== undefined) {
            app.isPublicClient = dto.isPublicClient;
            if (app.isPublicClient) {
                app.clientSecret = null;
            } else if (!app.clientSecret) {
                app.clientSecret = generateHexSecret(32);
            }
        }

        if (dto.name !== undefined) app.name = dto.name;
        if (dto.description !== undefined) app.description = dto.description;
        if (dto.rootUrl !== undefined) app.rootUrl = dto.rootUrl;
        if (dto.homeUrl !== undefined) app.homeUrl = dto.homeUrl;

        // Redirect URIs sync
        if (dto.validRedirectUris !== undefined) {
            app.validRedirectUris = dto.validRedirectUris;
            app.allowedRedirectUrls = dto.validRedirectUris;
        } else if (dto.allowedRedirectUrls !== undefined) {
            app.allowedRedirectUrls = dto.allowedRedirectUrls;
            app.validRedirectUris = dto.allowedRedirectUrls;
        }

        if (dto.validPostLogoutRedirectUris !== undefined) {
            app.validPostLogoutRedirectUris = dto.validPostLogoutRedirectUris;
        }
        if (dto.webOrigins !== undefined) {
            app.webOrigins = dto.webOrigins;
        }

        // Capability flags
        if (dto.standardFlowEnabled !== undefined) app.standardFlowEnabled = dto.standardFlowEnabled;
        if (dto.implicitFlowEnabled !== undefined) app.implicitFlowEnabled = dto.implicitFlowEnabled;
        if (dto.directAccessGrantsEnabled !== undefined) app.directAccessGrantsEnabled = dto.directAccessGrantsEnabled;
        if (dto.serviceAccountsEnabled !== undefined) app.serviceAccountsEnabled = dto.serviceAccountsEnabled;
        if (dto.requirePkce !== undefined) app.requirePkce = dto.requirePkce;
        if (dto.requireAppAssignment !== undefined) app.requireAppAssignment = dto.requireAppAssignment;
        if (dto.rbacMode !== undefined) app.rbacMode = dto.rbacMode;

        // Legacy auth flags
        if (dto.oauthEnabled !== undefined) app.oauthEnabled = dto.oauthEnabled;
        if (dto.enabledProviders !== undefined) app.enabledProviders = dto.enabledProviders;
        if (dto.passwordLoginEnabled !== undefined) app.passwordLoginEnabled = dto.passwordLoginEnabled;
        if (dto.registrationEnabled !== undefined) app.registrationEnabled = dto.registrationEnabled;
        if (dto.emailVerificationRequired !== undefined) app.emailVerificationRequired = dto.emailVerificationRequired;
        if (dto.defaultRegisterRoles !== undefined) {
            const normalizedRoles = await this.normalizeAndValidateRegisterRoles(
                dto.defaultRegisterRoles,
            );
            if (scope && this.tenantScope && normalizedRoles.length > 0) {
                this.tenantScope.assertRoleAssignableByActor(scope, normalizedRoles);
            }
            app.defaultRegisterRoles = normalizedRoles;
        }
        if (dto.autoAssignOnRegister !== undefined) {
            app.autoAssignOnRegister = dto.autoAssignOnRegister;
        }

        // Scopes update
        if (dto.scopeIds !== undefined) {
            app.allowedScopes = await this.scopesService.findByIds(dto.scopeIds);
        }
        if (app.rbacMode === 'CENTRALIZED') {
            app.allowedScopes = await this.ensurePermissionsScopeForCentralized(
                app.allowedScopes ?? [],
                app.rbacMode,
            );
        }

        await this.repo.save(app);
        await this.cache?.del(`apps:${code}`);
        return this.findByCodeOrFail(code, actor);
    }

    async remove(code: string, actor?: ActorRequestContext): Promise<void> {
        const app = await this.findByCodeOrFail(code, actor);
        await this.repo.delete(app.id);
        await this.cache?.del(`apps:${code}`);
    }

    /**
     * Transfers ONLY the client application registration (`tenantId`) to another workspace.
     * Users, roles, and permissions remain in their own workspaces unless transferred separately.
     */
    async transferWorkspace(
        code: string,
        targetTenantRef: string,
        actor?: ActorRequestContext,
    ): Promise<{
        app: AppSetting;
        previousTenantId: string | null;
        targetTenantId: string;
        targetTenantSlug: string;
    }> {
        if (code === 'angkorgate-console') {
            throw new ForbiddenException('Platform admin console client cannot be transferred');
        }
        const app = await this.findByCodeOrFail(code, actor);
        const scope = await this.resolveActorScope(actor);
        if (!this.tenantScope) {
            throw new BadRequestException('Workspace service unavailable');
        }
        const targetTenant = await this.tenantScope.assertTargetTenantWritable(scope, targetTenantRef);
        const previousTenantId = app.tenantId ?? null;

        await this.repo.update(app.id, { tenantId: targetTenant.id });
        await this.cache?.del(`apps:${code}`);

        const updated = await this.findByCode(code);
        return {
            app: updated ?? { ...app, tenantId: targetTenant.id },
            previousTenantId,
            targetTenantId: targetTenant.id,
            targetTenantSlug: targetTenant.slug,
        };
    }

    /**
     * Zero-Downtime Secret Rotation:
     * Moves existing secret to secondaryClientSecret with a configurable grace period (default 24h).
     */
    async regenerateSecret(
        code: string,
        gracePeriodHours: number = 24,
        actor?: ActorRequestContext,
    ): Promise<{
        appCode: string;
        clientSecret: string;
        secondaryClientSecret?: string | null;
        secondarySecretExpiresAt?: Date | null;
    }> {
        const app = await this.findByCodeOrFail(code, actor);
        if (app.isPublicClient) {
            app.isPublicClient = false;
        }

        // Store old secret as secondary during grace window
        if (app.clientSecret) {
            app.secondaryClientSecret = app.clientSecret;
            app.secondarySecretExpiresAt = new Date(Date.now() + gracePeriodHours * 3600 * 1000);
        }

        const newSecret = generateHexSecret(32);
        app.clientSecret = newSecret;

        await this.repo.save(app);
        await this.cache?.del(`apps:${code}`);

        return {
            appCode: code,
            clientSecret: newSecret,
            secondaryClientSecret: app.secondaryClientSecret,
            secondarySecretExpiresAt: app.secondarySecretExpiresAt,
        };
    }

    async setScopes(code: string, scopeIds: string[], actor?: ActorRequestContext): Promise<AppSetting> {
        const app = await this.findByCodeOrFail(code, actor);
        app.allowedScopes = await this.scopesService.findByIds(scopeIds);
        await this.repo.save(app);
        await this.cache?.del(`apps:${code}`);
        return this.findByCodeOrFail(code, actor);
    }

    async toggleActive(
        code: string,
        feature: 'passwordLogin' | 'oauth' | 'registration' = 'passwordLogin',
        actor?: ActorRequestContext,
    ): Promise<AppSetting> {
        const app = await this.findByCodeOrFail(code, actor);
        if (feature === 'oauth') {
            app.oauthEnabled = !app.oauthEnabled;
        } else if (feature === 'registration') {
            app.registrationEnabled = !app.registrationEnabled;
        } else {
            app.passwordLoginEnabled = !app.passwordLoginEnabled;
        }
        const saved = await this.repo.save(app);
        await this.cache?.del(`apps:${code}`);
        return saved;
    }

    private safeCompareSecret(provided: string, expected: string): boolean {
        const a = Buffer.from(provided, 'utf8');
        const b = Buffer.from(expected, 'utf8');
        if (a.length !== b.length) return false;
        return timingSafeEqual(a, b);
    }

    /**
     * Validates whether a provided secret matches primary or unexpired secondary secret.
     */
    async validateSecret(code: string, providedSecret: string): Promise<boolean> {
        if (!providedSecret) return false;
        const app = await this.findByCode(code);
        if (!app) return false;
        if (app.isPublicClient) return true;

        if (app.clientSecret && this.safeCompareSecret(providedSecret, app.clientSecret)) {
            return true;
        }

        if (
            app.secondaryClientSecret &&
            this.safeCompareSecret(providedSecret, app.secondaryClientSecret) &&
            app.secondarySecretExpiresAt &&
            app.secondarySecretExpiresAt > new Date()
        ) {
            return true;
        }

        return false;
    }

    /** Narrow API — used by OAuth and Auth to resolve the caller's app. */
    async getContext(code: string | undefined): Promise<AppSetting | null> {
        if (!code) return null;
        return this.findByCode(code);
    }

    /**
     * Checks whether a user is allowed to authenticate into the given application.
     * - If the app does not exist or `requireAppAssignment` is false, returns true.
     * - If `requireAppAssignment` is true, returns true only if `(userId, app.id)` exists in `user_app_access`.
     */
    async canUserAccessApp(appCode: string, userId: string): Promise<boolean> {
        if (!appCode) return true;
        const app = await this.findByCode(appCode);
        if (!app || !app.requireAppAssignment) {
            return true;
        }
        if (!userId || !this.appAccess) {
            return false;
        }
        return this.appAccess.hasAccess(app.id, userId);
    }

    async getAppUsers(appCode: string, actor?: ActorRequestContext): Promise<AppUsersResponseDto> {
        await this.findByCodeOrFail(appCode, actor);
        if (!this.appAccess) {
            throw new NotFoundException(`App ${appCode} access service unavailable`);
        }
        return this.appAccess.getAppUsers(appCode);
    }

    async setAppUsers(
        appCode: string,
        userIds: string[],
        actorId?: string | null,
        actor?: ActorRequestContext,
    ): Promise<AppUsersResponseDto> {
        const scope = await this.resolveActorScope(actor);
        await this.findByCodeOrFail(appCode, actor);
        if (scope && this.tenantScope) {
            if (typeof this.tenantScope.assertUsersManageAccess === 'function') {
                await this.tenantScope.assertUsersManageAccess(scope, userIds);
            } else {
                for (const uid of userIds) {
                    await this.tenantScope.assertUserManageAccess(scope, uid);
                }
            }
        }
        if (!this.appAccess) {
            throw new NotFoundException(`App ${appCode} access service unavailable`);
        }
        return this.appAccess.setAppUsers(appCode, userIds, actorId);
    }

    async assignUserToApp(
        appCode: string,
        userId: string,
        actorId?: string | null,
        actor?: ActorRequestContext,
    ): Promise<AssignAppUserResultDto> {
        const scope = await this.resolveActorScope(actor);
        await this.findByCodeOrFail(appCode, actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        if (!this.appAccess) {
            throw new NotFoundException(`App ${appCode} access service unavailable`);
        }
        return this.appAccess.assignUserToApp(appCode, userId, actorId);
    }

    async removeUserFromApp(
        appCode: string,
        userId: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        await this.findByCodeOrFail(appCode, actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        if (!this.appAccess) {
            throw new NotFoundException(`App ${appCode} access service unavailable`);
        }
        return this.appAccess.removeUserFromApp(appCode, userId);
    }
}
