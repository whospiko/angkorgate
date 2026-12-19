import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LeaveRequest } from '../entities/leave-request.entity';
import { LeavePolicy, type QuotaLeaveType } from '../entities/leave-policy.entity';
import { Employee } from '../entities/employee.entity';
import {
    CreateLeaveRequestDto,
    ReviewLeaveRequestDto,
    UpdateLeavePolicyDto,
} from '../dto/leave-request.dto';
import { EmployeesService } from './employees.service';
import { PublicHolidaysService } from './public-holidays.service';
import { AuditService } from '../../audit/services/audit.service';
import { WebhooksService } from '../../webhooks/webhooks.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService, type ResolvedActorScope } from '../../tenants/tenant-scope.service';
import { normalizePagination } from '../../common/utils/pagination.util';
import { applyHrAppScopeFilter, applyHrTenantScopeFilter, isGlobalHrScope } from '../utils/app-scope.util';

const DEFAULT_LEAVE_POLICIES: {
    leaveType: QuotaLeaveType;
    annualQuotaDays: number;
    enforceQuota: boolean;
}[] = [
    { leaveType: 'ANNUAL', annualQuotaDays: 18, enforceQuota: true },
    { leaveType: 'SICK', annualQuotaDays: 10, enforceQuota: true },
    { leaveType: 'MATERNITY', annualQuotaDays: 90, enforceQuota: true },
];

@Injectable()
export class LeaveRequestsService {
    constructor(
        @InjectRepository(LeaveRequest)
        private readonly repo: Repository<LeaveRequest>,
        @InjectRepository(LeavePolicy)
        private readonly policyRepo: Repository<LeavePolicy>,
        private readonly employees: EmployeesService,
        private readonly audit: AuditService,
        @Optional()
        private readonly webhooks?: WebhooksService,
        @Optional()
        @InjectRepository(Employee)
        private readonly employeeRepo?: Repository<Employee>,
        @Optional()
        private readonly holidays?: PublicHolidaysService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async resolveActorScope(actor?: ActorRequestContext): Promise<ResolvedActorScope | null> {
        if (!actor || !this.tenantScope) return null;
        return this.tenantScope.resolveScope(actor);
    }

    /**
     * Counts calendar days in [startDate, endDate] inclusive, excluding any dates in holidayDates.
     */
    countEffectiveLeaveDays(
        startDate: string,
        endDate: string,
        holidayDates?: Set<string>,
    ): number {
        if (startDate > endDate) return 0;
        const startMs = new Date(`${startDate}T00:00:00Z`).getTime();
        const endMs = new Date(`${endDate}T00:00:00Z`).getTime();
        if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0;

        let count = 0;
        for (let ms = startMs; ms <= endMs; ms += 86_400_000) {
            const iso = new Date(ms).toISOString().slice(0, 10);
            if (!holidayDates?.has(iso)) {
                count++;
            }
        }
        return count;
    }

    private async adjustEmployeeUsedBalance(
        employeeId: string,
        leaveType: string,
        deltaDays: number,
    ): Promise<void> {
        if (!this.employeeRepo || deltaDays === 0) return;
        if (leaveType !== 'ANNUAL' && leaveType !== 'SICK') return;

        const emp = await this.employeeRepo.findOne({ where: { id: employeeId } });
        if (!emp) return;

        if (leaveType === 'ANNUAL') {
            emp.usedAnnualDays = Math.max(0, (emp.usedAnnualDays ?? 0) + deltaDays);
        } else if (leaveType === 'SICK') {
            emp.usedSickDays = Math.max(0, (emp.usedSickDays ?? 0) + deltaDays);
        }
        await this.employeeRepo.save(emp);
    }

    async create(
        employeeId: string,
        dto: CreateLeaveRequestDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<LeaveRequest> {
        const employee = await this.employees.findByIdOrFail(employeeId, actor);

        if (dto.startDate > dto.endDate) {
            throw new BadRequestException('Leave startDate cannot be after endDate');
        }

        const overlap = await this.repo
            .createQueryBuilder('l')
            .where('l.employeeId = :eid', { eid: employeeId })
            .andWhere('l.status IN (:...statuses)', { statuses: ['PENDING', 'APPROVED'] })
            .andWhere('(l.startDate <= :endDate AND l.endDate >= :startDate)', {
                startDate: dto.startDate,
                endDate: dto.endDate,
            })
            .getExists();

        if (overlap) {
            throw new ConflictException(
                'An overlapping pending or approved leave request already exists for these dates',
            );
        }

        // Enforce yearly quota when configured for ANNUAL / SICK / MATERNITY
        if (
            dto.leaveType === 'ANNUAL' ||
            dto.leaveType === 'SICK' ||
            dto.leaveType === 'MATERNITY'
        ) {
            const policies = await this.getPolicies();
            const policy = policies.find((p) => p.leaveType === dto.leaveType);
            if (policy?.enforceQuota) {
                const year = parseInt(dto.startDate.slice(0, 4), 10);
                const summary = await this.getBalanceSummary(employeeId, year);
                const bal = summary.items.find((i) => i.leaveType === dto.leaveType);
                const holidayDates =
                    (await this.holidays?.getHolidayDateSet(
                        dto.startDate,
                        dto.endDate,
                        employee.appCode,
                    )) ?? new Set<string>();
                const requestedDays = this.countEffectiveLeaveDays(
                    dto.startDate,
                    dto.endDate,
                    holidayDates,
                );
                const available = Math.max(0, (bal?.remainingDays ?? 0) - (bal?.pendingDays ?? 0));
                if (requestedDays > available) {
                    throw new BadRequestException(
                        `Insufficient ${dto.leaveType} leave balance: requested ${requestedDays} day(s), available ${available} day(s) in ${year}`,
                    );
                }
            }
        }

        const saved = await this.repo.save(
            this.repo.create({
                employeeId,
                leaveType: dto.leaveType,
                startDate: dto.startDate,
                endDate: dto.endDate,
                reason: dto.reason ?? null,
                attachmentName: dto.attachmentName ?? null,
                attachmentMimeType: dto.attachmentMimeType ?? null,
                attachmentDataUrl: dto.attachmentDataUrl ?? null,
                assignedApproverId: employee.managerId ?? null,
                status: 'PENDING',
            }),
        );

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.leave.request',
            entity: 'leave_request',
            entityId: saved.id,
            newValue: {
                employeeId,
                leaveType: saved.leaveType,
                startDate: saved.startDate,
                endDate: saved.endDate,
            },
        });

        void this.webhooks?.emitEvent('leave.requested', {
            id: saved.id,
            employeeId: saved.employeeId,
            leaveType: saved.leaveType,
            startDate: saved.startDate,
            endDate: saved.endDate,
        });

        return saved;
    }

    async findByEmployee(employeeId: string, actor?: ActorRequestContext): Promise<LeaveRequest[]> {
        await this.employees.findByIdOrFail(employeeId, actor);
        return this.repo
            .createQueryBuilder('l')
            .leftJoin('l.reviewedBy', 'rev')
            .addSelect(['rev.id', 'rev.email', 'rev.phone'])
            .leftJoin('l.assignedApprover', 'app')
            .addSelect(['app.id', 'app.employeeCode', 'app.fullName'])
            .where('l.employeeId = :eid', { eid: employeeId })
            .orderBy('l.startDate', 'DESC')
            .addOrderBy('l.createdAt', 'DESC')
            .getMany();
    }

    async findAll(params: {
        status?: string;
        employeeId?: string;
        assignedApproverId?: string;
        appCode?: string;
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
            .createQueryBuilder('l')
            .leftJoinAndSelect('l.employee', 'emp')
            .leftJoin('l.reviewedBy', 'rev')
            .addSelect(['rev.id', 'rev.email', 'rev.phone'])
            .leftJoin('l.assignedApprover', 'app')
            .addSelect(['app.id', 'app.employeeCode', 'app.fullName']);

        if (params.status) {
            qb.andWhere('l.status = :status', { status: params.status.toUpperCase() });
        }
        if (params.employeeId) {
            qb.andWhere('l.employeeId = :eid', { eid: params.employeeId });
        }
        if (params.assignedApproverId) {
            qb.andWhere('l.assignedApproverId = :aid', { aid: params.assignedApproverId });
        }
        applyHrTenantScopeFilter(qb, 'emp', scope);
        applyHrAppScopeFilter(qb, 'emp', params.appCode);

        qb.orderBy('l.createdAt', 'DESC').skip(skip).take(limit);

        const [data, total] = await qb.getManyAndCount();
        return { data, total, page, limit };
    }

    async findAssignedApprovals(managerEmployeeId: string, status?: string): Promise<LeaveRequest[]> {
        const qb = this.repo
            .createQueryBuilder('l')
            .leftJoinAndSelect('l.employee', 'emp')
            .leftJoin('l.reviewedBy', 'rev')
            .addSelect(['rev.id', 'rev.email', 'rev.phone'])
            .where('l.assignedApproverId = :mid', { mid: managerEmployeeId });

        if (status) {
            qb.andWhere('l.status = :status', { status: status.toUpperCase() });
        }

        return qb.orderBy('l.createdAt', 'DESC').getMany();
    }

    async reviewForManager(
        id: string,
        managerEmployeeId: string,
        dto: ReviewLeaveRequestDto,
        actorId?: string,
    ): Promise<LeaveRequest> {
        const leave = await this.repo.findOne({ where: { id } });
        if (!leave) throw new NotFoundException(`Leave request ${id} not found`);
        if (leave.assignedApproverId !== managerEmployeeId) {
            throw new ForbiddenException('You are not the assigned manager for this leave request');
        }
        return this.review(id, dto, actorId);
    }

    async review(
        id: string,
        dto: ReviewLeaveRequestDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<LeaveRequest> {
        const leave = await this.repo.findOne({ where: { id } });
        if (!leave) throw new NotFoundException(`Leave request ${id} not found`);
        await this.employees.findByIdOrFail(leave.employeeId, actor);

        if (leave.status !== 'PENDING') {
            throw new BadRequestException(
                `Cannot review leave request with status '${leave.status}'`,
            );
        }

        leave.status = dto.decision;
        leave.reviewedById = actorId ?? null;
        leave.reviewedAt = new Date();
        leave.reviewNote = dto.reviewNote ?? null;

        let effectiveDays: number | undefined;
        if (dto.decision === 'APPROVED') {
            const employeeForLeave = this.employeeRepo
                ? await this.employeeRepo.findOne({
                      where: { id: leave.employeeId },
                      select: { id: true, appCode: true },
                  })
                : null;
            const holidayDates =
                (await this.holidays?.getHolidayDateSet(
                    leave.startDate,
                    leave.endDate,
                    employeeForLeave?.appCode,
                )) ?? new Set<string>();
            effectiveDays = this.countEffectiveLeaveDays(
                leave.startDate,
                leave.endDate,
                holidayDates,
            );
            await this.adjustEmployeeUsedBalance(
                leave.employeeId,
                leave.leaveType,
                effectiveDays,
            );
        }

        const saved = await this.repo.save(leave);

        void this.audit.log({
            actorId: actorId ?? null,
            action: `employee.leave.${dto.decision.toLowerCase()}`,
            entity: 'leave_request',
            entityId: id,
            oldValue: { status: 'PENDING' },
            newValue: { status: saved.status, reviewNote: saved.reviewNote },
        });

        if (saved.status === 'APPROVED') {
            void this.webhooks?.emitEvent('leave.approved', {
                id: saved.id,
                employeeId: saved.employeeId,
                leaveType: saved.leaveType,
                startDate: saved.startDate,
                endDate: saved.endDate,
                reviewedById: saved.reviewedById,
            });
        } else if (saved.status === 'REJECTED') {
            void this.webhooks?.emitEvent('leave.rejected', {
                id: saved.id,
                employeeId: saved.employeeId,
                leaveType: saved.leaveType,
                startDate: saved.startDate,
                endDate: saved.endDate,
                reviewedById: saved.reviewedById,
                reviewNote: saved.reviewNote ?? null,
            });
        }

        return saved;
    }

    async cancel(id: string, actorId?: string, actor?: ActorRequestContext): Promise<LeaveRequest> {
        const leave = await this.repo.findOne({ where: { id } });
        if (!leave) throw new NotFoundException(`Leave request ${id} not found`);
        await this.employees.findByIdOrFail(leave.employeeId, actor);

        if (leave.status === 'CANCELLED' || leave.status === 'REJECTED') {
            throw new BadRequestException(
                `Leave request is already '${leave.status}'`,
            );
        }

        const prevStatus = leave.status;
        leave.status = 'CANCELLED';
        const saved = await this.repo.save(leave);

        if (prevStatus === 'APPROVED') {
            const holidayDates =
                (await this.holidays?.getHolidayDateSet(leave.startDate, leave.endDate)) ??
                new Set<string>();
            const effectiveDays = this.countEffectiveLeaveDays(
                leave.startDate,
                leave.endDate,
                holidayDates,
            );
            await this.adjustEmployeeUsedBalance(
                leave.employeeId,
                leave.leaveType,
                -effectiveDays,
            );
        }

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.leave.cancel',
            entity: 'leave_request',
            entityId: id,
            oldValue: { status: prevStatus },
            newValue: { status: 'CANCELLED' },
        });

        void this.webhooks?.emitEvent('leave.cancelled', {
            id: saved.id,
            employeeId: saved.employeeId,
            leaveType: saved.leaveType,
            startDate: saved.startDate,
            endDate: saved.endDate,
            previousStatus: prevStatus,
        });

        return saved;
    }

    async cancelForEmployee(
        id: string,
        employeeId: string,
        actorId?: string,
    ): Promise<LeaveRequest> {
        const leave = await this.repo.findOne({ where: { id, employeeId } });
        if (!leave) {
            throw new NotFoundException(`Leave request ${id} not found for this employee`);
        }
        return this.cancel(id, actorId);
    }

    async getPolicies(): Promise<LeavePolicy[]> {
        const existing = await this.policyRepo.find({ order: { leaveType: 'ASC' } });
        const byType = new Map(existing.map((p) => [p.leaveType, p]));
        const missing = DEFAULT_LEAVE_POLICIES.filter((d) => !byType.has(d.leaveType));
        if (missing.length > 0) {
            for (const def of missing) {
                const created = await this.policyRepo.save(this.policyRepo.create(def));
                byType.set(created.leaveType, created);
            }
        }
        return DEFAULT_LEAVE_POLICIES.map((d) => byType.get(d.leaveType)!);
    }

    async updatePolicy(
        leaveType: QuotaLeaveType,
        dto: UpdateLeavePolicyDto,
        actorId?: string,
    ): Promise<LeavePolicy> {
        let policy = await this.policyRepo.findOne({ where: { leaveType } });
        if (!policy) {
            policy = this.policyRepo.create({
                leaveType,
                annualQuotaDays: dto.annualQuotaDays,
                enforceQuota: dto.enforceQuota ?? true,
            });
        } else {
            policy.annualQuotaDays = dto.annualQuotaDays;
            if (dto.enforceQuota !== undefined) {
                policy.enforceQuota = dto.enforceQuota;
            }
        }
        const saved = await this.policyRepo.save(policy);
        void this.audit.log({
            actorId: actorId ?? null,
            action: 'employee.leave_policy.update',
            entity: 'leave_policy',
            entityId: saved.id,
            newValue: {
                leaveType: saved.leaveType,
                annualQuotaDays: saved.annualQuotaDays,
                enforceQuota: saved.enforceQuota,
            },
        });
        return saved;
    }

    async getBalanceSummary(
        employeeId: string,
        year: number = new Date().getUTCFullYear(),
    ): Promise<{
        year: number;
        annualLeaveQuota: number;
        sickLeaveQuota: number;
        usedAnnualDays: number;
        usedSickDays: number;
        remainingAnnualDays: number;
        remainingSickDays: number;
        items: {
            leaveType: QuotaLeaveType;
            allowanceDays: number;
            usedDays: number;
            pendingDays: number;
            remainingDays: number;
        }[];
    }> {
        const policies = await this.getPolicies();
        const yearStart = `${year}-01-01`;
        const yearEnd = `${year}-12-31`;
        const [requests, holidayDates] = await Promise.all([
            this.findByEmployee(employeeId),
            this.holidays?.getHolidayDateSet(yearStart, yearEnd) ?? Promise.resolve(new Set<string>()),
        ]);

        const countDaysInYear = (start: string, end: string): number => {
            const clampedStart = start < yearStart ? yearStart : start;
            const clampedEnd = end > yearEnd ? yearEnd : end;
            if (clampedStart > clampedEnd) return 0;
            return this.countEffectiveLeaveDays(clampedStart, clampedEnd, holidayDates);
        };

        const items = policies.map(({ leaveType, annualQuotaDays }) => {
            let usedDays = 0;
            let pendingDays = 0;
            for (const req of requests) {
                if (req.leaveType !== leaveType) continue;
                const days = countDaysInYear(req.startDate, req.endDate);
                if (req.status === 'APPROVED') usedDays += days;
                else if (req.status === 'PENDING') pendingDays += days;
            }
            return {
                leaveType,
                allowanceDays: annualQuotaDays,
                usedDays,
                pendingDays,
                remainingDays: Math.max(0, annualQuotaDays - usedDays),
            };
        });

        const annual = items.find((i) => i.leaveType === 'ANNUAL');
        const sick = items.find((i) => i.leaveType === 'SICK');

        return {
            year,
            annualLeaveQuota: annual?.allowanceDays ?? 18,
            sickLeaveQuota: sick?.allowanceDays ?? 10,
            usedAnnualDays: annual?.usedDays ?? 0,
            usedSickDays: sick?.usedDays ?? 0,
            remainingAnnualDays: annual?.remainingDays ?? 18,
            remainingSickDays: sick?.remainingDays ?? 10,
            items,
        };
    }
}
