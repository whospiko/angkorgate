import {
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleDestroy,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from '../entities/audit-log.entity';
import { AuditLogResponseDto, PaginatedAuditLogsDto } from '../dto/audit-log-response.dto';
import { normalizePagination } from '../../common/utils/pagination.util';
import { TelegramAlertService } from '../../system/services/telegram-alert.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService } from '../../tenants/tenant-scope.service';

export interface AuditEvent {
    actorId?: string | null;
    action: string;
    entity: string;
    entityId?: string | null;
    tenantId?: string | null;
    oldValue?: Record<string, unknown> | null;
    newValue?: Record<string, unknown> | null;
    ipAddress?: string | null;
}

@Injectable()
export class AuditService implements OnModuleDestroy {
    private readonly logger = new Logger(AuditService.name);
    private static readonly pendingWrites = new Set<Promise<unknown>>();

    constructor(
        @InjectRepository(AuditLog)
        private readonly logRepo: Repository<AuditLog>,
        @Optional()
        private readonly telegramAlerts?: TelegramAlertService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    /**
     * Flush all pending in-flight audit writes.
     */
    static async flush(): Promise<void> {
        if (AuditService.pendingWrites.size > 0) {
            await Promise.allSettled(Array.from(AuditService.pendingWrites));
        }
    }

    async flush(): Promise<void> {
        return AuditService.flush();
    }

    async onModuleDestroy(): Promise<void> {
        await AuditService.flush();
    }

    /**
     * Write an audit row. Fire-and-forget — never blocks business logic.
     * Errors are logged but never thrown — auditing must not break the app.
     */
    async log(event: AuditEvent): Promise<void> {
        this.telegramAlerts?.notifyAuditMutation(event);
        const writePromise = (async () => {
            try {
                await this.logRepo.save(
                    this.logRepo.create({
                        actorId: event.actorId ?? null,
                        action: event.action,
                        entity: event.entity,
                        entityId: event.entityId ?? null,
                        tenantId: event.tenantId ?? null,
                        oldValue: event.oldValue ?? null,
                        newValue: event.newValue ?? null,
                        ipAddress: event.ipAddress ?? null,
                    }),
                );
            } catch (err: any) {
                // 1. If invalid input syntax for type uuid (e.g. non-UUID entityId like 'default'),
                // retry with entityId: null and preserve raw identifier in newValue
                if (err?.code === '22P02' && event.entityId) {
                    try {
                        const fallbackNewValue = {
                            ...(event.newValue || {}),
                            _entityIdentifier: event.entityId,
                        };
                        await this.logRepo.save(
                            this.logRepo.create({
                                actorId: event.actorId ?? null,
                                action: event.action,
                                entity: event.entity,
                                entityId: null,
                                oldValue: event.oldValue ?? null,
                                newValue: fallbackNewValue,
                                ipAddress: event.ipAddress ?? null,
                            }),
                        );
                        return;
                    } catch {
                        // ignore secondary error
                    }
                }

                // 2. If actorId violates foreign key constraint (e.g. user deleted or truncated),
                // fall back to saving without actorId to preserve audit record.
                if (err?.code === '23503' && event.actorId) {
                    try {
                        await this.logRepo.save(
                            this.logRepo.create({
                                actorId: null,
                                action: event.action,
                                entity: event.entity,
                                entityId: event.entityId ?? null,
                                oldValue: event.oldValue ?? null,
                                newValue: event.newValue ?? null,
                                ipAddress: event.ipAddress ?? null,
                            }),
                        );
                        return;
                    } catch {
                        // ignore secondary error
                    }
                }
                // Never propagate — audit failures must not break business flows
                this.logger.error(
                    `Failed to write audit log: ${event.action} on ${event.entity}`,
                    err instanceof Error ? err.stack : String(err),
                );
            }
        })();

        AuditService.pendingWrites.add(writePromise);
        void writePromise.finally(() => AuditService.pendingWrites.delete(writePromise));

        if (process.env.NODE_ENV === 'test') {
            await writePromise;
        }
    }

    /** Convenience alias with clearer intent in business code. */
    async record(event: AuditEvent): Promise<void> {
        return this.log(event);
    }

    private async resolveAuditScopeFilter(actor?: ActorRequestContext): Promise<{
        restricted: boolean;
        tenantId: string | null;
        visibleUserIds: string[];
    }> {
        if (!actor || !this.tenantScope) {
            return { restricted: false, tenantId: null, visibleUserIds: [] };
        }
        const scope = await this.tenantScope.resolveScope(actor);
        if (scope.isPlatformAdmin && !scope.tenant) {
            return { restricted: false, tenantId: null, visibleUserIds: [] };
        }
        const visibleSet = await this.tenantScope.getVisibleUserIds(scope);
        const visibleUserIds = visibleSet ? Array.from(visibleSet) : [];
        return {
            restricted: true,
            tenantId: scope.tenant?.id ?? null,
            visibleUserIds,
        };
    }

    /** Audit log query and retrieval API */
    async query(params: {
        actorId?: string;
        entity?: string;
        entityId?: string;
        action?: string;
        from?: Date;
        to?: Date;
        page?: number;
        limit?: number;
        actor?: ActorRequestContext;
    }): Promise<PaginatedAuditLogsDto> {
        const { page, limit, skip } = normalizePagination(params.page, params.limit);
        const scopeFilter = await this.resolveAuditScopeFilter(params.actor);

        if (
            scopeFilter.restricted &&
            !scopeFilter.tenantId &&
            scopeFilter.visibleUserIds.length === 0
        ) {
            return { data: [], total: 0, page, limit };
        }

        const qb = this.logRepo.createQueryBuilder('a');
        if (params.actorId) qb.andWhere('a.actorId = :actorId', { actorId: params.actorId });
        if (params.entity) qb.andWhere('a.entity = :entity', { entity: params.entity });
        if (params.entityId) qb.andWhere('a.entityId = :entityId', { entityId: params.entityId });
        if (params.action) qb.andWhere('a.action = :action', { action: params.action });
        if (params.from && params.to) {
            qb.andWhere('a.createdAt BETWEEN :from AND :to', { from: params.from, to: params.to });
        } else if (params.from) {
            qb.andWhere('a.createdAt BETWEEN :from AND :to', { from: params.from, to: new Date() });
        }

        if (scopeFilter.restricted) {
            if (scopeFilter.tenantId && scopeFilter.visibleUserIds.length > 0) {
                qb.andWhere(
                    '(a.tenantId = :auditTenantId OR (a.tenantId IS NULL AND a.actorId IN (:...visibleActorIds)))',
                    {
                        auditTenantId: scopeFilter.tenantId,
                        visibleActorIds: scopeFilter.visibleUserIds,
                    },
                );
            } else if (scopeFilter.tenantId) {
                qb.andWhere('a.tenantId = :auditTenantId', { auditTenantId: scopeFilter.tenantId });
            } else {
                qb.andWhere('a.actorId IN (:...visibleActorIds)', {
                    visibleActorIds: scopeFilter.visibleUserIds,
                });
            }
        }

        qb.orderBy('a.createdAt', 'DESC').skip(skip).take(limit);
        const [rows, total] = await qb.getManyAndCount();

        return {
            data: rows.map(AuditLogResponseDto.fromEntity),
            total,
            page,
            limit,
        };
    }

    async findByEntity(
        entity: string,
        entityId: string,
        actor?: ActorRequestContext,
    ): Promise<AuditLogResponseDto[]> {
        const res = await this.query({ entity, entityId, page: 1, limit: 100, actor });
        return res.data;
    }

    async getDistinctActions(actor?: ActorRequestContext): Promise<string[]> {
        const scopeFilter = await this.resolveAuditScopeFilter(actor);
        if (
            scopeFilter.restricted &&
            !scopeFilter.tenantId &&
            scopeFilter.visibleUserIds.length === 0
        ) {
            return [];
        }
        const qb = this.logRepo
            .createQueryBuilder('a')
            .select('DISTINCT a.action', 'action')
            .orderBy('action', 'ASC');
        if (scopeFilter.restricted) {
            if (scopeFilter.tenantId && scopeFilter.visibleUserIds.length > 0) {
                qb.andWhere(
                    '(a.tenantId = :auditTenantId OR (a.tenantId IS NULL AND a.actorId IN (:...visibleActorIds)))',
                    {
                        auditTenantId: scopeFilter.tenantId,
                        visibleActorIds: scopeFilter.visibleUserIds,
                    },
                );
            } else if (scopeFilter.tenantId) {
                qb.andWhere('a.tenantId = :auditTenantId', { auditTenantId: scopeFilter.tenantId });
            } else {
                qb.andWhere('a.actorId IN (:...visibleActorIds)', {
                    visibleActorIds: scopeFilter.visibleUserIds,
                });
            }
        }
        const rows = await qb.getRawMany<{ action: string }>();
        return rows.map((r) => r.action);
    }

    async findById(id: string, actor?: ActorRequestContext): Promise<AuditLogResponseDto> {
        const log = await this.logRepo.findOne({ where: { id } });
        if (!log) throw new NotFoundException(`Audit log ${id} not found`);
        const scopeFilter = await this.resolveAuditScopeFilter(actor);
        if (scopeFilter.restricted) {
            const tenantMatches = Boolean(scopeFilter.tenantId && log.tenantId === scopeFilter.tenantId);
            const actorMatches = Boolean(log.actorId && scopeFilter.visibleUserIds.includes(log.actorId));
            if (!tenantMatches && !(log.tenantId === null && actorMatches)) {
                throw new ForbiddenException('Audit log is outside your workspace scope');
            }
        }
        return AuditLogResponseDto.fromEntity(log);
    }
}