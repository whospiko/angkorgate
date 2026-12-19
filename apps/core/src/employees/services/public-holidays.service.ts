import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PublicHoliday } from '../entities/public-holiday.entity';
import { CreatePublicHolidayDto } from '../dto/public-holiday.dto';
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
export class PublicHolidaysService {
    constructor(
        @InjectRepository(PublicHoliday)
        private readonly repo: Repository<PublicHoliday>,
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

    async findAll(
        year?: number,
        appCode?: string,
        actor?: ActorRequestContext,
    ): Promise<PublicHoliday[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope && appCode && appCode.trim() && appCode !== 'all' && appCode !== '_global' && appCode !== 'global') {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }
        const all = await this.repo.find({ order: { date: 'ASC' } });
        const byYear =
            !year || Number.isNaN(year)
                ? all
                : all.filter((h) => h.isRecurring || h.date.startsWith(`${year}-`));
        return filterRowsByAppCode(filterRowsByTenantScope(byYear, scope), appCode);
    }

    async create(
        dto: CreatePublicHolidayDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<PublicHoliday> {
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
                date: dto.date,
                name: dto.name.trim(),
                description: dto.description?.trim() || null,
                isRecurring: dto.isRecurring ?? false,
                appCode,
                tenantId,
            }),
        );

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.holiday.create',
            entity: 'public_holiday',
            entityId: saved.id,
            newValue: {
                date: saved.date,
                name: saved.name,
                isRecurring: saved.isRecurring,
                appCode: saved.appCode,
            },
        });

        return saved;
    }

    async remove(
        id: string,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<{ deleted: true; id: string }> {
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException(`Public holiday ${id} not found`);
        }
        const scope = await this.resolveActorScope(actor);
        assertHrRecordAccess(existing, scope);

        await this.repo.remove(existing);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.holiday.delete',
            entity: 'public_holiday',
            entityId: id,
            oldValue: {
                date: existing.date,
                name: existing.name,
                isRecurring: existing.isRecurring,
            },
        });

        return { deleted: true, id };
    }

    /**
     * Returns a Set of YYYY-MM-DD dates within [startDate, endDate] that are public holidays,
     * expanding recurring holidays across every year spanned by the range.
     */
    async getHolidayDateSet(
        startDate: string,
        endDate: string,
        appCode?: string | null,
    ): Promise<Set<string>> {
        const allHolidays = await this.repo.find();
        const holidays = appCode
            ? filterRowsByAppCode(allHolidays, appCode, { includeGlobal: true })
            : filterRowsByAppCode(allHolidays, '_global');
        const result = new Set<string>();
        const startYear = parseInt(startDate.slice(0, 4), 10);
        const endYear = parseInt(endDate.slice(0, 4), 10);

        for (const h of holidays) {
            if (!h.isRecurring) {
                if (h.date >= startDate && h.date <= endDate) {
                    result.add(h.date);
                }
            } else {
                const mmdd = h.date.slice(5); // MM-DD
                for (let yr = startYear; yr <= endYear; yr++) {
                    const candidate = `${yr}-${mmdd}`;
                    if (candidate >= startDate && candidate <= endDate) {
                        result.add(candidate);
                    }
                }
            }
        }

        return result;
    }
}
