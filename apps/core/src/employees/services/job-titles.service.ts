import { ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobTitle } from '../entities/job-title.entity';
import { CreateJobTitleDto } from '../dto/create-job-title.dto';
import { UpdateJobTitleDto } from '../dto/update-job-title.dto';
import { AuditService } from '../../audit/services/audit.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { applyHrAppScopeFilter, filterRowsByAppCode, normalizeHrAppCode } from '../utils/app-scope.util';

@Injectable()
export class JobTitlesService {
    constructor(
        @InjectRepository(JobTitle)
        private readonly repo: Repository<JobTitle>,
        private readonly audit: AuditService,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
    ) { }

    async create(dto: CreateJobTitleDto, actorId?: string): Promise<JobTitle> {
        const exists = await this.repo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Job title ${dto.code} exists`);
        const appCode = normalizeHrAppCode(dto.appCode);
        if (appCode && this.appAccess) {
            await this.appAccess.validateAppCodes([appCode]);
        }
        const saved = await this.repo.save(
            this.repo.create({
                ...dto,
                appCode,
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

    async findAll(category?: string, appCode?: string): Promise<JobTitle[]> {
        const rows = await this.repo.find({
            where: category ? { category } : {},
            order: { code: 'ASC' },
        });
        return filterRowsByAppCode(rows, appCode);
    }

    async findByCodeOrFail(code: string): Promise<JobTitle> {
        const j = await this.repo.findOne({ where: { code } });
        if (!j) throw new NotFoundException(`Job title ${code} not found`);
        return j;
    }

    async update(code: string, dto: UpdateJobTitleDto, actorId?: string): Promise<JobTitle> {
        const j = await this.findByCodeOrFail(code);
        const oldValue = {
            name: j.name,
            category: j.category,
            appCode: j.appCode,
            isActive: j.isActive,
        };
        const nextAppCode =
            dto.appCode !== undefined ? normalizeHrAppCode(dto.appCode) : j.appCode;
        if (dto.appCode !== undefined && nextAppCode && this.appAccess) {
            await this.appAccess.validateAppCodes([nextAppCode]);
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

    async remove(code: string, actorId?: string): Promise<void> {
        const j = await this.findByCodeOrFail(code);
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
