import {
    BadRequestException,
    ForbiddenException,
    HttpException,
    HttpStatus,
    Inject,
    Injectable,
    NotFoundException,
    OnModuleDestroy,
    Optional,
    UnauthorizedException,
    forwardRef,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { ApiKey } from '../entities/api-key.entity';
import { CreateApiKeyDto } from '../dto/create-api-key.dto';
import { UpdateApiKeyDto } from '../dto/update-api-key.dto';
import {
    ApiKeyCreatedResponseDto,
    ApiKeyResponseDto,
} from '../dto/api-key-response.dto';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { CacheService } from '../../cache/cache.service';
import {
    EXPOSED_RESOURCE_SCHEMAS,
    matchExposedResourceEndpoint,
    type ResourceEndpointMeta,
    type ResourceFieldMeta,
    type ResourceSchemaMeta,
} from '../constants/resource-catalog.constants';

export type { ResourceEndpointMeta, ResourceFieldMeta, ResourceSchemaMeta };

const USERS_RESOURCE_PATH_RE = /^\/users(\/|$)/;
const ROLES_RESOURCE_PATH_RE = /^\/rbac\/roles(\/|$)/;
const PERMISSIONS_RESOURCE_PATH_RE =
    /^\/rbac\/(permissions|export|import|overrides)(\/|$)/;

const USAGE_FLUSH_INTERVAL_MS = 60_000;

@Injectable()
export class ApiKeysService implements OnModuleDestroy {
    private readonly pendingUsage = new Map<string, { count: number; lastUsedAt: Date }>();
    private readonly usageFlushTimer: NodeJS.Timeout | null = null;

    constructor(
        @InjectRepository(ApiKey)
        private readonly repo: Repository<ApiKey>,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
        @Optional()
        @Inject(forwardRef(() => RbacService))
        private readonly rbac?: RbacService,
        @Optional()
        private readonly cache?: CacheService,
    ) {
        if (process.env.NODE_ENV !== 'test') {
            this.usageFlushTimer = setInterval(() => {
                void this.flushPendingUsage();
            }, USAGE_FLUSH_INTERVAL_MS);
            this.usageFlushTimer.unref?.();
        }
    }

    async onModuleDestroy(): Promise<void> {
        if (this.usageFlushTimer) {
            clearInterval(this.usageFlushTimer);
        }
        await this.flushPendingUsage();
    }

    async flushPendingUsage(): Promise<void> {
        if (this.pendingUsage.size === 0) return;
        const snapshot = Array.from(this.pendingUsage.entries());
        this.pendingUsage.clear();

        const results = await Promise.allSettled(
            snapshot.map(([id, entry]) => {
                const safeDelta = Math.max(1, Math.floor(entry.count));
                return this.repo
                    .createQueryBuilder()
                    .update(ApiKey)
                    .set({
                        lastUsedAt: entry.lastUsedAt,
                        totalRequests: () => `total_requests + ${safeDelta}`,
                    })
                    .where('id = :id', { id })
                    .execute();
            }),
        );

        // Re-queue counts for any failed updates so transient DB errors never lose usage metrics
        results.forEach((res, idx) => {
            if (res.status === 'rejected') {
                const [id, entry] = snapshot[idx];
                const current = this.pendingUsage.get(id);
                if (current) {
                    current.count += entry.count;
                    if (entry.lastUsedAt > current.lastUsedAt) {
                        current.lastUsedAt = entry.lastUsedAt;
                    }
                } else {
                    this.pendingUsage.set(id, { count: entry.count, lastUsedAt: entry.lastUsedAt });
                }
            }
        });
    }

    private recordApiKeyUsage(keyId: string): void {
        if (process.env.NODE_ENV === 'test') {
            this.repo
                .createQueryBuilder()
                .update(ApiKey)
                .set({
                    lastUsedAt: new Date(),
                    totalRequests: () => 'total_requests + 1',
                })
                .where('id = :id', { id: keyId })
                .execute()
                .catch(() => {});
            return;
        }

        const existing = this.pendingUsage.get(keyId);
        if (existing) {
            existing.count += 1;
            existing.lastUsedAt = new Date();
        } else {
            this.pendingUsage.set(keyId, { count: 1, lastUsedAt: new Date() });
        }
    }

    private async assertRequestedPermissionsAllowed(
        requested: string[],
        actor?: ActorRequestContext,
    ): Promise<void> {
        if (!actor || requested.length === 0) return;
        if (!actor.userId) {
            throw new ForbiddenException(
                'Authenticated actor user ID is required to assign API key permissions',
            );
        }
        if (actor.roles?.includes('SUPER_ADMIN')) return;
        if (!this.rbac) {
            throw new ForbiddenException('Permission validation service unavailable');
        }
        const actorPerms = new Set(await this.rbac.getUserPermissions(actor.userId));
        const missing = requested.filter((p) => !actorPerms.has(p));
        if (missing.length > 0) {
            throw new ForbiddenException(
                `Cannot assign permission(s) you do not hold: ${missing.join(', ')}`,
            );
        }
    }

    private async assertKeyAccess(key: ApiKey, actor?: ActorRequestContext): Promise<void> {
        if (!actor || !this.tenantScope) return;
        const scope = await this.tenantScope.resolveScope(actor);
        if (scope.isPlatformAdmin) {
            if (scope.tenant && key.tenantId && key.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('API key belongs to another workspace');
            }
            return;
        }
        if (!key.tenantId) {
            throw new ForbiddenException('Global API keys can only be accessed by platform administrators');
        }
        if (scope.tenant && key.tenantId !== scope.tenant.id) {
            throw new ForbiddenException('API key belongs to another workspace');
        }
        if (key.appCode && !scope.accessibleAppCodes?.includes(key.appCode)) {
            throw new ForbiddenException('API key is bound to an application you do not control');
        }
        if (!scope.canManageTenantAll && key.userId !== scope.userId) {
            throw new ForbiddenException('You can only manage your own API keys');
        }
    }

    /**
     * Introspection catalog of business resources exposed for API Key integrations
     */
    getSchemaResources(): ResourceSchemaMeta[] {
        return EXPOSED_RESOURCE_SCHEMAS;
    }

    async create(
        dto: CreateApiKeyDto,
        userId: string,
        actor?: ActorRequestContext,
    ): Promise<ApiKeyCreatedResponseDto> {
        const scope = actor && this.tenantScope
            ? await this.tenantScope.resolveScope(actor)
            : null;
        if (scope && this.tenantScope && dto.appCode) {
            this.tenantScope.assertAppCodeWritable(scope, dto.appCode);
        }
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;

        const env = dto.environment || 'live';
        // 32 random bytes = 64 hex characters
        const randomHex = crypto.randomBytes(32).toString('hex');
        const secretKey = `ag_${env}_${randomHex}`;
        const keyPrefix = secretKey.slice(0, 12); // e.g. ag_live_4a89
        const lastFour = secretKey.slice(-4);
        const keyHash = crypto.createHash('sha256').update(secretKey).digest('hex');

        let expiresAt: Date | null = null;
        if (dto.expirationDays && dto.expirationDays > 0) {
            expiresAt = new Date();
            expiresAt.setDate(expiresAt.getDate() + dto.expirationDays);
        }

        const allowedResources = dto.allowedResources && dto.allowedResources.length > 0
            ? dto.allowedResources
            : ['users'];

        const allowedMethods = dto.allowedMethods || {
            users: ['GET'],
        };

        const allowedEndpoints = dto.allowedEndpoints || {};

        const permissions = dto.permissions || ['user:read'];
        await this.assertRequestedPermissionsAllowed(permissions, actor);

        const apiKey = this.repo.create({
            name: dto.name,
            keyPrefix,
            keyHash,
            lastFour,
            userId,
            appCode: dto.appCode || null,
            tenantId,
            status: 'ACTIVE',
            allowedResources,
            allowedMethods,
            allowedEndpoints,
            permissions,
            fieldProjections: dto.fieldProjections || {},
            rateLimit: dto.rateLimit || 120,
            expiresAt,
            totalRequests: 0,
        });

        const saved = await this.repo.save(apiKey);

        return {
            ...this.toResponseDto(saved),
            secretKey, // Shown only once upon creation
        };
    }

    async findAll(userId?: string, actor?: ActorRequestContext): Promise<ApiKeyResponseDto[]> {
        const query = this.repo.createQueryBuilder('k')
            .leftJoinAndSelect('k.user', 'u')
            .orderBy('k.created_at', 'DESC');

        if (actor && this.tenantScope) {
            const scope = await this.tenantScope.resolveScope(actor);
            if (scope.isPlatformAdmin) {
                if (scope.tenant) {
                    query.andWhere('k.tenant_id = :tenantId', { tenantId: scope.tenant.id });
                }
            } else {
                if (scope.tenant) {
                    query.andWhere('k.tenant_id = :tenantId', { tenantId: scope.tenant.id });
                }
                if (!scope.canManageTenantAll) {
                    query.andWhere('k.user_id = :ownerUserId', { ownerUserId: scope.userId });
                }
            }
        } else if (userId) {
            query.where('k.user_id = :userId', { userId });
        }

        const keys = await query.getMany();
        return keys.map((k) => this.toResponseDto(k));
    }

    async findByIdOrFail(id: string, actor?: ActorRequestContext): Promise<ApiKeyResponseDto> {
        const key = await this.repo.findOne({
            where: { id },
            relations: { user: true },
        });
        if (!key) throw new NotFoundException(`API key with ID ${id} not found`);
        await this.assertKeyAccess(key, actor);
        return this.toResponseDto(key);
    }

    async update(
        id: string,
        dto: UpdateApiKeyDto,
        actor?: ActorRequestContext,
    ): Promise<ApiKeyResponseDto> {
        const key = await this.repo.findOne({ where: { id } });
        if (!key) throw new NotFoundException(`API key with ID ${id} not found`);
        await this.assertKeyAccess(key, actor);

        if (key.status === 'REVOKED' && dto.status !== undefined && dto.status !== 'REVOKED') {
            throw new BadRequestException('Revoked API keys cannot be reactivated');
        }
        if (dto.permissions !== undefined) {
            await this.assertRequestedPermissionsAllowed(dto.permissions, actor);
        }

        if (dto.name !== undefined) key.name = dto.name;
        if (dto.status !== undefined) key.status = dto.status;
        if (dto.allowedResources !== undefined) key.allowedResources = dto.allowedResources;
        if (dto.allowedMethods !== undefined) key.allowedMethods = dto.allowedMethods;
        if (dto.allowedEndpoints !== undefined) key.allowedEndpoints = dto.allowedEndpoints;
        if (dto.permissions !== undefined) key.permissions = dto.permissions;
        if (dto.fieldProjections !== undefined) key.fieldProjections = dto.fieldProjections;
        if (dto.rateLimit !== undefined) key.rateLimit = dto.rateLimit;
        if (dto.expiresAt !== undefined) key.expiresAt = dto.expiresAt;

        const saved = await this.repo.save(key);
        return this.toResponseDto(saved);
    }

    async revoke(id: string, actor?: ActorRequestContext): Promise<ApiKeyResponseDto> {
        return this.update(id, { status: 'REVOKED' }, actor);
    }

    async remove(id: string, actor?: ActorRequestContext): Promise<void> {
        const key = await this.repo.findOne({ where: { id } });
        if (!key) {
            throw new NotFoundException(`API key with ID ${id} not found`);
        }
        await this.assertKeyAccess(key, actor);
        await this.repo.delete(id);
    }

    /**
     * Validate an API key in handshake requests and enforce method/resource restrictions
     */
    async validateApiKey(
        rawKey: string,
        method?: string,
        path?: string,
    ): Promise<ApiKey> {
        if (!rawKey || typeof rawKey !== 'string') {
            throw new UnauthorizedException('API key is missing or invalid');
        }

        const keyHash = crypto.createHash('sha256').update(rawKey.trim()).digest('hex');
        const key = await this.repo.findOne({
            where: { keyHash },
            relations: { user: true },
        });

        if (!key) {
            throw new UnauthorizedException('Invalid API key');
        }

        if (key.status !== 'ACTIVE') {
            throw new UnauthorizedException(`API key is ${key.status.toLowerCase()}`);
        }

        if (!key.user || !key.user.isActive || key.user.deletedAt != null) {
            throw new UnauthorizedException('API key owner account is inactive or deleted');
        }

        if (key.expiresAt && new Date(key.expiresAt).getTime() < Date.now()) {
            key.status = 'EXPIRED';
            await this.repo.save(key);
            throw new UnauthorizedException('API key has expired');
        }

        // Enforce per-API-key rate limit (requests per minute) when configured
        if (this.cache && key.rateLimit && key.rateLimit > 0) {
            const { count } = await this.cache.incrementWithExpiry(
                `apikey:rl:${key.id}`,
                60_000,
            );
            if (count > key.rateLimit) {
                throw new HttpException(
                    `API key rate limit exceeded (${key.rateLimit} req/min)`,
                    HttpStatus.TOO_MANY_REQUESTS,
                );
            }
        }

        // Granular HTTP Method and Resource restriction
        if (path && method) {
            const cleanPath = path.toLowerCase();
            const normalizedMethod = method.toUpperCase() as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

            let matchedResource: string | null = null;
            if (USERS_RESOURCE_PATH_RE.test(cleanPath)) matchedResource = 'users';
            else if (ROLES_RESOURCE_PATH_RE.test(cleanPath)) matchedResource = 'roles';
            else if (PERMISSIONS_RESOURCE_PATH_RE.test(cleanPath)) matchedResource = 'permissions';

            if (matchedResource) {
                // Verify resource is allowed
                if (!key.allowedResources.includes(matchedResource)) {
                    throw new ForbiddenException(
                        `Access to resource '${matchedResource}' is not permitted for this API Key`,
                    );
                }

                // Verify method is allowed for this resource
                const resourceMethods = key.allowedMethods?.[matchedResource];
                if (resourceMethods && Array.isArray(resourceMethods) && resourceMethods.length > 0) {
                    const normalizedAllowed = resourceMethods.map((m) => m.toUpperCase());
                    if (!normalizedAllowed.includes(normalizedMethod)) {
                        throw new ForbiddenException(
                            `HTTP method ${normalizedMethod} is not permitted for this API Key on '${matchedResource}'. Permitted: [${normalizedAllowed.join(', ')}]`,
                        );
                    }
                }

                // Verify granular endpoint allowlist when configured for this resource
                const resourceEndpoints = key.allowedEndpoints?.[matchedResource];
                if (
                    resourceEndpoints &&
                    Array.isArray(resourceEndpoints) &&
                    resourceEndpoints.length > 0
                ) {
                    const matchedSignature = matchExposedResourceEndpoint(
                        matchedResource,
                        normalizedMethod,
                        cleanPath,
                    );
                    const normalizedAllowedEndpoints = new Set(
                        resourceEndpoints.map((entry) => {
                            const parts = entry.trim().split(/\s+/);
                            if (parts.length >= 2) {
                                return `${parts[0].toUpperCase()} ${parts[1].toLowerCase()}`;
                            }
                            return entry.trim().toLowerCase();
                        }),
                    );
                    const candidateKey = matchedSignature
                        ? `${matchedSignature.split(' ')[0].toUpperCase()} ${matchedSignature.split(' ')[1].toLowerCase()}`
                        : `${normalizedMethod} ${cleanPath}`;

                    if (!normalizedAllowedEndpoints.has(candidateKey)) {
                        throw new ForbiddenException(
                            `Endpoint '${matchedSignature || `${normalizedMethod} ${path}`}' is not permitted for this API Key`,
                        );
                    }
                }
            }
        }

        // Debounce usage counters in production to avoid hot-row UPDATE lock contention per request
        this.recordApiKeyUsage(key.id);

        return key;
    }

    private toResponseDto(entity: ApiKey): ApiKeyResponseDto {
        const maskedKey = `${entity.keyPrefix}••••••••${entity.lastFour}`;
        return {
            id: entity.id,
            name: entity.name,
            keyPrefix: entity.keyPrefix,
            lastFour: entity.lastFour,
            maskedKey,
            userId: entity.userId,
            userEmail: entity.user?.email || undefined,
            appCode: entity.appCode,
            tenantId: entity.tenantId ?? null,
            status: entity.status,
            allowedResources: entity.allowedResources || [],
            allowedMethods: entity.allowedMethods || {},
            allowedEndpoints: entity.allowedEndpoints || {},
            permissions: entity.permissions || [],
            fieldProjections: entity.fieldProjections || {},
            rateLimit: entity.rateLimit,
            expiresAt: entity.expiresAt,
            lastUsedAt: entity.lastUsedAt,
            totalRequests: Number(entity.totalRequests || 0),
            createdAt: entity.createdAt,
            updatedAt: entity.updatedAt,
        };
    }
}
