import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PublicHoliday } from '../entities/public-holiday.entity';
import { CreatePublicHolidayDto } from '../dto/public-holiday.dto';
import { AuditService } from '../../audit/services/audit.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { filterRowsByAppCode, normalizeHrAppCode } from '../utils/app-scope.util';

@Injectable()
export class PublicHolidaysService {
    constructor(
        @InjectRepository(PublicHoliday)
        private readonly repo: Repository<PublicHoliday>,
        private readonly audit: AuditService,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
    ) { }

    async findAll(year?: number, appCode?: string): Promise<PublicHoliday[]> {
        const all = await this.repo.find({ order: { date: 'ASC' } });
        const byYear =
            !year || Number.isNaN(year)
                ? all
                : all.filter((h) => h.isRecurring || h.date.startsWith(`${year}-`));
        return filterRowsByAppCode(byYear, appCode);
    }

    async create(dto: CreatePublicHolidayDto, actorId?: string): Promise<PublicHoliday> {
        const appCode = normalizeHrAppCode(dto.appCode);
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

    async remove(id: string, actorId?: string): Promise<{ deleted: true; id: string }> {
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) {
            throw new NotFoundException(`Public holiday ${id} not found`);
        }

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
