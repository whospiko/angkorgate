import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobTitle } from '../entities/job-title.entity';
import { CreateJobTitleDto } from '../dto/create-job-title.dto';
import { UpdateJobTitleDto } from '../dto/update-job-title.dto';
import { AuditService } from '../../audit/services/audit.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService, type ResolvedActorScope } from '../../tenants/tenant-scope.service';
import {
    assertHrRecordAccess,
    filterRowsByAppCode,
    filterRowsByTenantScope,
    normalizeHrAppCode,
} from '../utils/app-scope.util';

@Injectable()
export class JobTitlesService {
    constructor(
        @InjectRepository(JobTitle)
        private readonly repo: Repository<JobTitle>,
        private readonly audit: AuditService,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async resolveActorScope(actor?: ActorRequestContext): Promise<ResolvedActorScope | null> {
        if (!actor || !this.tenantScope) return null;
        return this.tenantScope.resolveScope(actor);
    }

    async create(
        dto: CreateJobTitleDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<JobTitle> {
        const exists = await this.repo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Job title ${dto.code} exists`);
        const scope = await this.resolveActorScope(actor);
        const appCode = normalizeHrAppCode(dto.appCode);
        if (scope && this.tenantScope) {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;
        if (appCode && this.appAccess) {
            await this.appAccess.validateAppCodes([appCode]);
        }
        const saved = await this.repo.save(
            this.repo.create({
                ...dto,
                appCode,
                tenantId,
            }),
        );

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'job_title.create',
            entity: 'job_title',
            entityId: saved.id,
            newValue: {
                code: saved.code,
                name: saved.name,
                category: saved.category,
                appCode: saved.appCode,
            },
        });

        return saved;
    }

    async findAll(
        category?: string,
        appCode?: string,
        actor?: ActorRequestContext,
    ): Promise<JobTitle[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope && appCode && appCode.trim() && appCode !== 'all' && appCode !== '_global' && appCode !== 'global') {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }
        const rows = await this.repo.find({
            where: category ? { category } : {},
            order: { code: 'ASC' },
        });
        return filterRowsByAppCode(filterRowsByTenantScope(rows, scope), appCode);
    }

    async findByCodeOrFail(code: string, actor?: ActorRequestContext): Promise<JobTitle> {
        const j = await this.repo.findOne({ where: { code } });
        if (!j) throw new NotFoundException(`Job title ${code} not found`);
        const scope = await this.resolveActorScope(actor);
        assertHrRecordAccess(j, scope);
        return j;
    }

    async update(
        code: string,
        dto: UpdateJobTitleDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<JobTitle> {
        const scope = await this.resolveActorScope(actor);
        const j = await this.findByCodeOrFail(code, actor);
        const oldValue = {
            name: j.name,
            category: j.category,
            appCode: j.appCode,
            isActive: j.isActive,
        };
        const nextAppCode =
            dto.appCode !== undefined ? normalizeHrAppCode(dto.appCode) : j.appCode;
        if (dto.appCode !== undefined) {
            if (scope && this.tenantScope) {
                this.tenantScope.assertAppCodeWritable(scope, nextAppCode);
            }
            if (nextAppCode && this.appAccess) {
                await this.appAccess.validateAppCodes([nextAppCode]);
            }
        }
        Object.assign(j, {
            ...dto,
            ...(dto.appCode !== undefined ? { appCode: nextAppCode } : {}),
        });
        const saved = await this.repo.save(j);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'job_title.update',
            entity: 'job_title',
            entityId: j.id,
            oldValue,
            newValue: dto as Record<string, unknown>,
        });

        return saved;
    }

    async remove(code: string, actorId?: string, actor?: ActorRequestContext): Promise<void> {
        const j = await this.findByCodeOrFail(code, actor);
        await this.repo.delete(j.id);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'job_title.delete',
            entity: 'job_title',
            entityId: j.id,
            oldValue: { code: j.code, name: j.name },
        });
    }
}
