import {
    ForbiddenException,
    Injectable,
    NotFoundException,
    Optional,
    UnauthorizedException,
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

export interface ResourceFieldMeta {
    name: string;
    label: string;
    type: string;
    isPii: boolean;
    isDefault: boolean;
}

export interface ResourceSchemaMeta {
    resource: string;
    title: string;
    description: string;
    basePath: string;
    supportedMethods: ('GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE')[];
    fields: ResourceFieldMeta[];
}

const EMPLOYEES_RESOURCE_PATH_RE =
    /^\/(employees|departments|job-titles|attendance-policies|leave-requests|leave-policies|attribute-schemas)(\/|$)/;
const USERS_RESOURCE_PATH_RE = /^\/users(\/|$)/;

@Injectable()
export class ApiKeysService {
    constructor(
        @InjectRepository(ApiKey)
        private readonly repo: Repository<ApiKey>,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async assertKeyAccess(key: ApiKey, actor?: ActorRequestContext): Promise<void> {
        if (!actor || !this.tenantScope) return;
        const scope = await this.tenantScope.resolveScope(actor);
        if (scope.isPlatformAdmin) {
            if (scope.tenant && key.tenantId && key.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('API key belongs to another workspace');
            }
            return;
        }
        if (scope.tenant && key.tenantId && key.tenantId !== scope.tenant.id) {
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
        return [
            {
                resource: 'employees',
                title: 'Employees & Organization',
                description: 'Staff directory, departments, job titles, positions, schedules, attendance, leaves, and documents',
                basePath: '/employees',
                supportedMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
                fields: [
                    { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
                    { name: 'userId', label: 'Linked User UUID', type: 'uuid', isPii: false, isDefault: true },
                    { name: 'appCode', label: 'App Client Code', type: 'string', isPii: false, isDefault: true },
                    { name: 'employeeCode', label: 'Employee Code', type: 'string', isPii: false, isDefault: true },
                    { name: 'fullName', label: 'Full Name', type: 'string', isPii: false, isDefault: true },
                    { name: 'gender', label: 'Gender', type: 'string', isPii: false, isDefault: true },
                    { name: 'employmentStatus', label: 'Employment Status', type: 'string', isPii: false, isDefault: true },
                    { name: 'employmentType', label: 'Employment Type', type: 'string', isPii: false, isDefault: true },
                    { name: 'managerId', label: 'Manager Employee UUID', type: 'uuid', isPii: false, isDefault: false },
                    { name: 'dateOfBirth', label: 'Date of Birth', type: 'date', isPii: true, isDefault: false },
                    { name: 'hireDate', label: 'Hire Date', type: 'date', isPii: false, isDefault: false },
                    { name: 'terminationDate', label: 'Termination Date', type: 'date', isPii: false, isDefault: false },
                    { name: 'phone', label: 'Phone Number', type: 'string', isPii: true, isDefault: false },
                    { name: 'nationalId', label: 'National ID / Tax ID', type: 'string', isPii: true, isDefault: false },
                    { name: 'address', label: 'Residential Address', type: 'string', isPii: true, isDefault: false },
                    { name: 'avatarUrl', label: 'Avatar URL', type: 'url', isPii: false, isDefault: false },
                    { name: 'annualLeaveQuota', label: 'Annual Leave Quota', type: 'number', isPii: false, isDefault: false },
                    { name: 'sickLeaveQuota', label: 'Sick Leave Quota', type: 'number', isPii: false, isDefault: false },
                    { name: 'usedAnnualDays', label: 'Used Annual Days', type: 'number', isPii: false, isDefault: false },
                    { name: 'usedSickDays', label: 'Used Sick Days', type: 'number', isPii: false, isDefault: false },
                    { name: 'positions', label: 'Assigned Positions', type: 'array', isPii: false, isDefault: false },
                    { name: 'schedules', label: 'Work Schedules', type: 'array', isPii: false, isDefault: false },
                    { name: 'createdAt', label: 'Created At', type: 'timestamp', isPii: false, isDefault: false },
                    { name: 'updatedAt', label: 'Updated At', type: 'timestamp', isPii: false, isDefault: false },
                ],
            },
            {
                resource: 'users',
                title: 'Users & Accounts',
                description: 'User directory, verification flags, roles, and session management',
                basePath: '/users',
                supportedMethods: ['GET', 'POST', 'PATCH', 'DELETE'],
                fields: [
                    { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
                    { name: 'email', label: 'Email Address', type: 'string', isPii: true, isDefault: true },
                    { name: 'phone', label: 'Phone Number', type: 'string', isPii: true, isDefault: false },
                    { name: 'fullName', label: 'Full Name', type: 'string', isPii: false, isDefault: true },
                    { name: 'avatarUrl', label: 'Avatar URL', type: 'url', isPii: false, isDefault: false },
                    { name: 'roles', label: 'Assigned Roles', type: 'array', isPii: false, isDefault: true },
                    { name: 'isActive', label: 'Active Status', type: 'boolean', isPii: false, isDefault: true },
                    { name: 'isEmailVerified', label: 'Email Verified', type: 'boolean', isPii: false, isDefault: false },
                    { name: 'isPhoneVerified', label: 'Phone Verified', type: 'boolean', isPii: false, isDefault: false },
                    { name: 'lastLoginAt', label: 'Last Login At', type: 'timestamp', isPii: false, isDefault: false },
                    { name: 'mustChangePassword', label: 'Must Change Password', type: 'boolean', isPii: false, isDefault: false },
                    { name: 'failedAttempts', label: 'Failed Attempts', type: 'number', isPii: false, isDefault: false },
                    { name: 'lockedUntil', label: 'Locked Until', type: 'timestamp', isPii: false, isDefault: false },
                    { name: 'oauthProviders', label: 'OAuth Providers', type: 'array', isPii: false, isDefault: false },
                    { name: 'createdAt', label: 'Created At', type: 'timestamp', isPii: false, isDefault: false },
                    { name: 'updatedAt', label: 'Updated At', type: 'timestamp', isPii: false, isDefault: false },
                ],
            },
        ];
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
            : ['employees'];

        const allowedMethods = dto.allowedMethods || {
            employees: ['GET'],
        };

        const permissions = dto.permissions || ['employee:read'];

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

        if (dto.name !== undefined) key.name = dto.name;
        if (dto.status !== undefined) key.status = dto.status;
        if (dto.allowedResources !== undefined) key.allowedResources = dto.allowedResources;
        if (dto.allowedMethods !== undefined) key.allowedMethods = dto.allowedMethods;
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

        if (key.expiresAt && new Date(key.expiresAt).getTime() < Date.now()) {
            key.status = 'EXPIRED';
            await this.repo.save(key);
            throw new UnauthorizedException('API key has expired');
        }

        // Granular HTTP Method and Resource restriction
        if (path && method) {
            const cleanPath = path.toLowerCase();
            const normalizedMethod = method.toUpperCase() as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

            let matchedResource: string | null = null;
            if (EMPLOYEES_RESOURCE_PATH_RE.test(cleanPath)) matchedResource = 'employees';
            else if (USERS_RESOURCE_PATH_RE.test(cleanPath)) matchedResource = 'users';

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
            }
        }

        // Asynchronously update last used and request count without blocking response
        this.repo.createQueryBuilder()
            .update(ApiKey)
            .set({
                lastUsedAt: new Date(),
                totalRequests: () => 'total_requests + 1',
            })
            .where('id = :id', { id: key.id })
            .execute()
            .catch(() => { });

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
