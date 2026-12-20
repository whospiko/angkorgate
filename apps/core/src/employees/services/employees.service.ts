import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { Employee, EmploymentStatus, EmploymentType } from '../entities/employee.entity';
import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { UpdateEmployeeDto } from '../dto/update-employee.dto';
import { EmployeeResponseDto } from '../dto/employee-response.dto';
import { UsersService } from '../../users/services/users.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { AuditService } from '../../audit/services/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService, type ResolvedActorScope } from '../../tenants/tenant-scope.service';
import { normalizePagination } from '../../common/utils/pagination.util';
import { isSqlite } from '../../common/utils/db-types.util';
import { buildCsv } from '../../common/utils/csv.util';
import {
    applyHrAppScopeFilter,
    applyHrTenantScopeFilter,
    assertHrRecordAccess,
    filterRowsByTenantScope,
    isGlobalHrScope,
    normalizeHrAppCode,
} from '../utils/app-scope.util';

const ALLOWED_EMPLOYMENT_STATUSES: ReadonlyArray<EmploymentStatus> = [
    'ACTIVE',
    'ON_LEAVE',
    'RESIGNED',
    'TERMINATED',
];

export interface OrgChartNode {
    id: string;
    employeeCode: string;
    appCode: string | null;
    fullName: string;
    employmentStatus: EmploymentStatus;
    employmentType: EmploymentType;
    managerId: string | null;
    primaryPosition: {
        jobTitleCode: string;
        jobTitleName: string;
        departmentCode: string | null;
        departmentName: string | null;
    } | null;
    children: OrgChartNode[];
}

@Injectable()
export class EmployeesService {
    constructor(
        @InjectRepository(Employee)
        private readonly repo: Repository<Employee>,
        private readonly users: UsersService,
        private readonly audit: AuditService,
        @Optional()
        private readonly webhooks?: WebhooksService,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async resolveActorScope(actor?: ActorRequestContext): Promise<ResolvedActorScope | null> {
        if (!actor || !this.tenantScope) return null;
        return this.tenantScope.resolveScope(actor);
    }

    private async validateAndSyncAppAccess(
        appCode: string | null,
        userId?: string | null,
        actorId?: string,
    ): Promise<void> {
        if (!appCode || !this.appAccess) return;
        await this.appAccess.validateAppCodes([appCode]);
        if (userId) {
            await this.appAccess.assignUserToApp(appCode, userId, actorId ?? null);
        }
    }

    async create(
        dto: CreateEmployeeDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<EmployeeResponseDto> {
        const scope = await this.resolveActorScope(actor);
        const normalizedAppCode = normalizeHrAppCode(dto.appCode);
        if (scope && this.tenantScope) {
            this.tenantScope.assertAppCodeWritable(scope, normalizedAppCode);
            if (dto.userId) {
                await this.tenantScope.assertUserManageAccess(scope, dto.userId);
            }
        }
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;

        if (dto.userId) {
            await this.assertUserLinkAvailable(dto.userId);
        }

        if (dto.managerId) {
            await this.assertManagerValid(null, dto.managerId);
        }

        await this.validateAndSyncAppAccess(normalizedAppCode, dto.userId, actorId);

        const employeeCode = dto.employeeCode?.trim()
            ? dto.employeeCode.trim().toUpperCase()
            : await this.nextCode();

        const codeExists = await this.repo.findOne({
            where: { employeeCode },
        });
        if (codeExists) {
            throw new ConflictException(`Employee code ${employeeCode} exists`);
        }

        const entity = this.repo.create({
            ...dto,
            appCode: normalizedAppCode,
            tenantId,
            employeeCode,
            userId: dto.userId ?? null,
            managerId: dto.managerId ?? null,
            employmentType: dto.employmentType ?? 'FULL_TIME',
        });
        const saved = await this.repo.save(entity);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.create',
            entity: 'employee',
            entityId: saved.id,
            newValue: {
                employeeCode: saved.employeeCode,
                fullName: saved.fullName,
                appCode: saved.appCode,
            },
        });

        void this.webhooks?.emitEvent('employee.onboarded', {
            id: saved.id,
            employeeCode: saved.employeeCode,
            fullName: saved.fullName,
            employmentType: saved.employmentType,
            managerId: saved.managerId,
        });

        return EmployeeResponseDto.fromEntity(saved);
    }

    async findByIdOrFail(id: string, actor?: ActorRequestContext): Promise<EmployeeResponseDto> {
        const e = await this.repo.findOne({
            where: { id },
            relations: {
                positions: { jobTitle: true, department: true },
                schedules: true,
            },
        });
        if (!e) throw new NotFoundException(`Employee ${id} not found`);
        const scope = await this.resolveActorScope(actor);
        assertHrRecordAccess(e, scope);
        return EmployeeResponseDto.fromEntity(e);
    }

    async findByUserId(userId: string, actor?: ActorRequestContext): Promise<EmployeeResponseDto | null> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        const e = await this.repo.findOne({
            where: { userId },
            relations: {
                positions: { jobTitle: true, department: true },
            },
        });
        if (!e) return null;
        assertHrRecordAccess(e, scope);
        return EmployeeResponseDto.fromEntity(e);
    }

    async findByCodeOrFail(code: string, actor?: ActorRequestContext): Promise<EmployeeResponseDto> {
        const normalizedCode = code.trim().toUpperCase();
        const e = await this.repo.findOne({
            where: { employeeCode: normalizedCode },
            relations: {
                positions: { jobTitle: true, department: true },
                schedules: true,
            },
        });
        if (!e) throw new NotFoundException(`Employee ${normalizedCode} not found`);
        const scope = await this.resolveActorScope(actor);
        assertHrRecordAccess(e, scope);
        return EmployeeResponseDto.fromEntity(e);
    }

    async findAll(params: {
        status?: string;
        employmentType?: string;
        departmentCode?: string;
        jobTitleCode?: string;
        appCode?: string;
        search?: string;
        page?: number;
        limit?: number;
        actor?: ActorRequestContext;
    }) {
        const { page, limit, skip } = normalizePagination(params.page, params.limit);
        const scope = await this.resolveActorScope(params.actor);
        if (scope && this.tenantScope && params.appCode && params.appCode.trim() && params.appCode !== 'all' && !isGlobalHrScope(params.appCode)) {
            this.tenantScope.assertAppCodeWritable(scope, params.appCode);
        }

        const qb = this.repo
            .createQueryBuilder('e')
            .leftJoinAndSelect('e.positions', 'pos')
            .leftJoinAndSelect('pos.jobTitle', 'jt')
            .leftJoinAndSelect('pos.department', 'd')
            .leftJoinAndSelect('e.schedules', 'sched');

        if (params.status) {
            qb.andWhere('e.employmentStatus = :status', {
                status: params.status.toUpperCase(),
            });
        }
        if (params.employmentType) {
            qb.andWhere('e.employmentType = :employmentType', {
                employmentType: params.employmentType.toUpperCase(),
            });
        }
        if (params.departmentCode) qb.andWhere('d.code = :dc', { dc: params.departmentCode });
        if (params.jobTitleCode) qb.andWhere('jt.code = :jc', { jc: params.jobTitleCode });
        applyHrTenantScopeFilter(qb, 'e', scope);
        applyHrAppScopeFilter(qb, 'e', params.appCode);
        if (params.search && params.search.trim().length > 0) {
            const term = `%${params.search.trim().toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(e.fullName) LIKE :q OR LOWER(e.employeeCode) LIKE :q OR LOWER(COALESCE(e.phone, \'\')) LIKE :q)',
                { q: term },
            );
        }

        qb.orderBy('e.fullName', 'ASC').skip(skip).take(limit);

        const [rows, total] = await qb.getManyAndCount();
        return {
            data: rows.map(EmployeeResponseDto.fromEntity),
            total,
            page,
            limit,
        };
    }

    async update(
        id: string,
        dto: UpdateEmployeeDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<EmployeeResponseDto> {
        const scope = await this.resolveActorScope(actor);
        const e = await this.repo.findOne({ where: { id } });
        if (!e) throw new NotFoundException(`Employee ${id} not found`);
        assertHrRecordAccess(e, scope);

        if (dto.managerId !== undefined && dto.managerId !== null) {
            await this.assertManagerValid(id, dto.managerId);
        }

        const before = {
            fullName: e.fullName,
            phone: e.phone,
            managerId: e.managerId,
            appCode: e.appCode,
            employmentType: e.employmentType,
        };
        const nextAppCode =
            dto.appCode !== undefined ? normalizeHrAppCode(dto.appCode) : e.appCode;
        if (dto.appCode !== undefined) {
            if (scope && this.tenantScope) {
                this.tenantScope.assertAppCodeWritable(scope, nextAppCode);
            }
            await this.validateAndSyncAppAccess(nextAppCode, e.userId, actorId);
        }
        Object.assign(e, {
            ...dto,
            ...(dto.appCode !== undefined ? { appCode: nextAppCode } : {}),
        });
        const saved = await this.repo.save(e);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.update',
            entity: 'employee',
            entityId: id,
            oldValue: before,
            newValue: dto as Record<string, unknown>,
        });

        void this.webhooks?.emitEvent('employee.updated', {
            id: saved.id,
            employeeCode: saved.employeeCode,
            fullName: saved.fullName,
            employmentStatus: saved.employmentStatus,
            employmentType: saved.employmentType,
            managerId: saved.managerId ?? null,
        });

        return EmployeeResponseDto.fromEntity(saved);
    }

    async getDirectReports(managerId: string, actor?: ActorRequestContext): Promise<EmployeeResponseDto[]> {
        await this.findByIdOrFail(managerId, actor);
        const rows = await this.repo.find({
            where: { managerId },
            relations: { positions: { jobTitle: true, department: true } },
            order: { fullName: 'ASC' },
        });
        return rows.map(EmployeeResponseDto.fromEntity);
    }

    async getOrgChart(appCode?: string, actor?: ActorRequestContext): Promise<OrgChartNode[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope && appCode && appCode.trim() && appCode !== 'all' && !isGlobalHrScope(appCode)) {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }
        const trimmed = appCode?.trim();
        const where =
            !trimmed || trimmed === 'all'
                ? undefined
                : isGlobalHrScope(trimmed)
                  ? { appCode: IsNull() }
                  : { appCode: trimmed };
        const rawRows = await this.repo.find({
            ...(where ? { where } : {}),
            relations: { positions: { jobTitle: true, department: true } },
            order: { fullName: 'ASC' },
        });
        const rows = filterRowsByTenantScope(rawRows, scope);

        const nodeMap = new Map<string, OrgChartNode>();
        for (const e of rows) {
            const primary =
                e.positions?.find((p) => p.isPrimary) ?? e.positions?.[0] ?? null;
            nodeMap.set(e.id, {
                id: e.id,
                employeeCode: e.employeeCode,
                appCode: e.appCode ?? null,
                fullName: e.fullName,
                employmentStatus: e.employmentStatus,
                employmentType: e.employmentType ?? 'FULL_TIME',
                managerId: e.managerId ?? null,
                primaryPosition: primary?.jobTitle
                    ? {
                          jobTitleCode: primary.jobTitle.code,
                          jobTitleName: primary.jobTitle.name,
                          departmentCode: primary.department?.code ?? null,
                          departmentName: primary.department?.name ?? null,
                      }
                    : null,
                children: [],
            });
        }

        const roots: OrgChartNode[] = [];
        for (const node of nodeMap.values()) {
            if (node.managerId && nodeMap.has(node.managerId)) {
                nodeMap.get(node.managerId)!.children.push(node);
            } else {
                roots.push(node);
            }
        }
        return roots;
    }

    async linkUser(
        id: string,
        userId: string | null,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<EmployeeResponseDto> {
        const scope = await this.resolveActorScope(actor);
        const e = await this.repo.findOne({ where: { id } });
        if (!e) throw new NotFoundException(`Employee ${id} not found`);
        assertHrRecordAccess(e, scope);

        const previousUserId = e.userId;
        if (userId && userId !== e.userId) {
            if (scope && this.tenantScope) {
                await this.tenantScope.assertUserManageAccess(scope, userId);
            }
            await this.assertUserLinkAvailable(userId, id);
        }

        e.userId = userId;
        const saved = await this.repo.save(e);
        if (userId && e.appCode) {
            await this.validateAndSyncAppAccess(e.appCode, userId, actorId);
        }

        void this.audit.log({
            actorId: actorId ?? null,
            action: userId ? 'employee.user.link' : 'employee.user.unlink',
            entity: 'employee',
            entityId: id,
            oldValue: { userId: previousUserId },
            newValue: { userId },
        });

        return EmployeeResponseDto.fromEntity(saved);
    }

    async setStatus(
        id: string,
        status: string,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const normalized = status.toUpperCase() as EmploymentStatus;
        if (!ALLOWED_EMPLOYMENT_STATUSES.includes(normalized)) {
            throw new BadRequestException(
                `Invalid employment status '${status}'. Allowed: ${ALLOWED_EMPLOYMENT_STATUSES.join(', ')}`,
            );
        }

        const scope = await this.resolveActorScope(actor);
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException(`Employee ${id} not found`);
        assertHrRecordAccess(existing, scope);

        const prevStatus = existing.employmentStatus;
        const isOffboarding = normalized === 'TERMINATED' || normalized === 'RESIGNED';
        const terminationDate = isOffboarding
            ? existing.terminationDate || new Date().toISOString().slice(0, 10)
            : normalized === 'ACTIVE'
              ? null
              : existing.terminationDate;

        await this.repo.update(id, {
            employmentStatus: normalized,
            terminationDate,
        });

        // Auto-deactivate linked auth account on employee offboarding
        if ((normalized === 'TERMINATED' || normalized === 'RESIGNED') && existing.userId) {
            await this.users.setActive(existing.userId, false);
            void this.audit.log({
                actorId: actorId ?? null,
                action: 'employee.offboarding.user_deactivated',
                entity: 'user',
                entityId: existing.userId,
                newValue: { employeeId: id, employmentStatus: normalized },
            });
        }

        if (normalized === 'TERMINATED' || normalized === 'RESIGNED') {
            void this.webhooks?.emitEvent('employee.terminated', {
                id: existing.id,
                employeeCode: existing.employeeCode,
                fullName: existing.fullName,
                userId: existing.userId ?? null,
                employmentStatus: normalized,
            });
        }

        void this.audit.log({
            actorId: actorId ?? null,
            action: `employee.status.${normalized.toLowerCase()}`,
            entity: 'employee',
            entityId: id,
            oldValue: { employmentStatus: prevStatus },
            newValue: { employmentStatus: normalized },
        });
    }

    async remove(id: string, actorId?: string, actor?: ActorRequestContext): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const existing = await this.repo.findOne({ where: { id } });
        if (!existing) throw new NotFoundException(`Employee ${id} not found`);
        assertHrRecordAccess(existing, scope);

        if (existing.userId) {
            await this.repo.update(id, { userId: null });
        }

        const result = await this.repo.softDelete(id);
        if (result.affected === 0) throw new NotFoundException(`Employee ${id} not found`);

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.delete',
            entity: 'employee',
            entityId: id,
            oldValue: { employeeCode: existing.employeeCode, fullName: existing.fullName },
            newValue: { softDeleted: true },
        });
    }

    /** Narrow domain queries for external module integration */
    async findByJobTitle(jobTitleCode: string): Promise<EmployeeResponseDto[]> {
        const rows = await this.repo
            .createQueryBuilder('e')
            .innerJoin('e.positions', 'pos')
            .innerJoin('pos.jobTitle', 'jt')
            .where('jt.code = :code', { code: jobTitleCode })
            .andWhere('e.employmentStatus = :status', { status: 'ACTIVE' })
            .orderBy('e.fullName', 'ASC')
            .getMany();
        return rows.map(EmployeeResponseDto.fromEntity);
    }

    async exists(id: string): Promise<boolean> {
        return (await this.repo.count({ where: { id } })) > 0;
    }

    async getFullName(id: string): Promise<string | null> {
        const e = await this.repo.findOne({ where: { id }, select: { id: true, fullName: true } });
        return e?.fullName ?? null;
    }

    private async assertManagerValid(
        employeeId: string | null,
        candidateManagerId: string,
    ): Promise<void> {
        if (employeeId && employeeId === candidateManagerId) {
            throw new BadRequestException('An employee cannot report to themselves');
        }
        const all = await this.repo.find({ select: { id: true, managerId: true } });
        const managerMap = new Map<string, string | null>();
        for (const item of all) {
            managerMap.set(item.id, item.managerId ?? null);
        }

        if (!managerMap.has(candidateManagerId)) {
            throw new NotFoundException(`Manager employee ${candidateManagerId} not found`);
        }

        if (!employeeId) return;

        let current: string | null = candidateManagerId;
        const visited = new Set<string>();
        while (current) {
            if (current === employeeId) {
                throw new BadRequestException('Circular reporting hierarchy is not allowed');
            }
            if (visited.has(current)) break;
            visited.add(current);
            current = managerMap.get(current) ?? null;
        }
    }

    private async assertUserLinkAvailable(userId: string, excludeEmployeeId?: string): Promise<void> {
        if (!(await this.users.exists(userId))) {
            throw new NotFoundException(`User ${userId} not found`);
        }
        const userLinked = await this.repo.findOne({ where: { userId } });
        if (userLinked && userLinked.id !== excludeEmployeeId) {
            throw new ConflictException(`User ${userId} already has an employee record`);
        }
    }

    /** Exports filtered employees (up to 1000 rows) as a CSV payload. */
    async exportCsv(params: {
        search?: string;
        status?: string;
        departmentId?: string;
        employmentType?: string;
        appCode?: string;
        actor?: ActorRequestContext;
    }): Promise<{ filename: string; contentType: string; total: number; csv: string }> {
        const { data } = await this.findAll({ ...params, page: 1, limit: 1000 });
        const headers = [
            'employeeCode',
            'appCode',
            'fullName',
            'employmentStatus',
            'employmentType',
            'managerId',
            'hireDate',
            'primaryDepartment',
            'primaryJobTitle',
            'createdAt',
        ];
        const rows = data.map((emp) => {
            const primaryPos =
                emp.positions?.find((p) => p.isPrimary) ?? emp.positions?.[0];
            return [
                emp.employeeCode,
                emp.appCode ?? '',
                emp.fullName,
                emp.employmentStatus,
                emp.employmentType,
                emp.managerId ?? '',
                emp.hireDate ?? '',
                primaryPos?.department?.name ?? '',
                primaryPos?.jobTitle?.name ?? '',
                emp.createdAt,
            ];
        });

        return {
            filename: 'employees-export.csv',
            contentType: 'text/csv',
            total: data.length,
            csv: buildCsv(headers, rows),
        };
    }

    /** Bulk-imports employee rows with optional duplicate detection by employeeCode or phone. */
    async importBulk(
        rows: CreateEmployeeDto[],
        skipDuplicates = true,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<{
        createdCount: number;
        skippedCount: number;
        errorCount: number;
        createdCodes: string[];
        skipped: { rowIndex: number; fullName: string; reason: string; existingCode: string }[];
        errors: { rowIndex: number; fullName: string; message: string }[];
    }> {
        const createdCodes: string[] = [];
        const skipped: {
            rowIndex: number;
            fullName: string;
            reason: string;
            existingCode: string;
        }[] = [];
        const errors: { rowIndex: number; fullName: string; message: string }[] = [];

        for (let i = 0; i < rows.length; i++) {
            const row = rows[i];
            if (skipDuplicates) {
                let existing: Employee | null = null;
                if (row.employeeCode?.trim()) {
                    existing = await this.repo.findOne({
                        where: { employeeCode: row.employeeCode.trim() },
                    });
                }
                if (!existing && row.phone?.trim()) {
                    existing = await this.repo.findOne({
                        where: { phone: row.phone.trim() },
                    });
                }
                if (existing) {
                    skipped.push({
                        rowIndex: i,
                        fullName: row.fullName,
                        reason: 'Duplicate employeeCode or phone',
                        existingCode: existing.employeeCode,
                    });
                    continue;
                }
            }

            try {
                const created = await this.create(row, actorId, actor);
                createdCodes.push(created.employeeCode);
            } catch (err) {
                errors.push({
                    rowIndex: i,
                    fullName: row.fullName,
                    message: err instanceof Error ? err.message : 'Failed to import row',
                });
            }
        }

        return {
            createdCount: createdCodes.length,
            skippedCount: skipped.length,
            errorCount: errors.length,
            createdCodes,
            skipped,
            errors,
        };
    }

    /** Generates EMP-0001, EMP-0002, ... when caller omits employeeCode. */
    private async nextCode(): Promise<string> {
        return this.repo.manager.transaction(async (em: EntityManager) => {
            const qb = em
                .createQueryBuilder(Employee, 'e')
                .where('e.employeeCode LIKE :p', { p: 'EMP-%' });

            if (typeof qb.withDeleted === 'function') {
                qb.withDeleted();
            }

            if (!isSqlite()) {
                qb.setLock('pessimistic_write');
            }

            const existing = await qb.select(['e.employeeCode']).getMany();
            const currentMax = existing.reduce((max, row) => {
                const match = /^EMP-(\d+)$/i.exec(row.employeeCode);
                const seq = match ? parseInt(match[1], 10) : 0;
                return Math.max(max, Number.isFinite(seq) ? seq : 0);
            }, 0);

            return `EMP-${String(currentMax + 1).padStart(4, '0')}`;
        });
    }
}
