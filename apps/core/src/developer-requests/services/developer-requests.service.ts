import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AuditService } from '../../audit/services/audit.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { TenantsService } from '../../tenants/tenants.service';
import { User } from '../../users/entities/user.entity';
import {
    DeveloperRequest,
    type DeveloperRequestStatus,
} from '../entities/developer-request.entity';
import type {
    ReviewDeveloperRequestDto,
    SubmitDeveloperRequestDto,
} from '../dto/developer-requests.dto';
import { InAppNotificationsService } from './in-app-notifications.service';

export interface DeveloperRequestItemDto {
    id: string;
    userId: string;
    userEmail: string | null;
    userFullName: string | null;
    userAvatarUrl: string | null;
    userRoles: string[];
    status: DeveloperRequestStatus;
    reason: string;
    organizationName: string | null;
    intendedApp: string | null;
    reviewedByUserId: string | null;
    reviewedByEmail: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface MyDeveloperRequestStatusDto {
    isDeveloper: boolean;
    hasPendingRequest: boolean;
    latestRequest: DeveloperRequest | null;
    requests: DeveloperRequest[];
}

const DEVELOPER_ELIGIBLE_EXISTING_ROLES = new Set([
    'DEVELOPER',
    'ADMIN',
    'SUPER_ADMIN',
]);

const RESERVED_WORKSPACE_SLUGS = new Set(['all', '_global', 'global', 'default']);

export function buildWorkspaceSlugFromName(name: string): string {
    const base = name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48);
    if (!base || RESERVED_WORKSPACE_SLUGS.has(base)) {
        return `dev-${Math.random().toString(36).slice(2, 8)}`;
    }
    return base;
}

@Injectable()
export class DeveloperRequestsService {
    constructor(
        @InjectRepository(DeveloperRequest)
        private readonly requestRepo: Repository<DeveloperRequest>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        private readonly rbacService: RbacService,
        private readonly notifications: InAppNotificationsService,
        @Optional()
        private readonly audit?: AuditService,
        @Optional()
        private readonly tenantsService?: TenantsService,
    ) {}

    async getMyStatus(userId: string): Promise<MyDeveloperRequestStatusDto> {
        const [roles, requests] = await Promise.all([
            this.rbacService.getUserRoleCodes(userId),
            this.requestRepo.find({
                where: { userId },
                order: { createdAt: 'DESC' },
            }),
        ]);

        const isDeveloper = roles.some((role) =>
            DEVELOPER_ELIGIBLE_EXISTING_ROLES.has(role.toUpperCase()),
        );
        const hasPendingRequest = requests.some((r) => r.status === 'PENDING');

        return {
            isDeveloper,
            hasPendingRequest,
            latestRequest: requests[0] ?? null,
            requests,
        };
    }

    async submitRequest(
        userId: string,
        dto: SubmitDeveloperRequestDto,
    ): Promise<DeveloperRequest> {
        const user = await this.userRepo.findOne({ where: { id: userId } });
        if (!user) {
            throw new NotFoundException('User account not found');
        }

        const roles = await this.rbacService.getUserRoleCodes(userId);
        if (
            roles.some((role) =>
                DEVELOPER_ELIGIBLE_EXISTING_ROLES.has(role.toUpperCase()),
            )
        ) {
            throw new ConflictException(
                'Your account already has Developer or Admin access.',
            );
        }

        const existingPending = await this.requestRepo.findOne({
            where: { userId, status: 'PENDING' },
        });
        if (existingPending) {
            throw new ConflictException(
                'You already have a pending developer account request.',
            );
        }

        const record = this.requestRepo.create({
            userId,
            status: 'PENDING',
            reason: dto.reason.trim(),
            organizationName: dto.organizationName?.trim() || null,
            intendedApp: dto.intendedApp?.trim() || null,
            reviewedByUserId: null,
            reviewedAt: null,
            reviewNote: null,
        });
        const saved = await this.requestRepo.save(record);

        const userLabel =
            user.fullName?.trim() || user.email || user.phone || user.id;
        const appSuffix = saved.intendedApp ? ` for ${saved.intendedApp}` : '';

        await this.notifications.notifyAdmins({
            type: 'DEVELOPER_REQUEST_SUBMITTED',
            title: 'New Developer Account Request',
            message: `${userLabel} requested Developer access${appSuffix}.`,
            href: '/developer-requests',
            metadata: {
                requestId: saved.id,
                userId,
                userEmail: user.email,
                intendedApp: saved.intendedApp,
            },
        });

        void this.audit?.log({
            actorId: userId,
            action: 'developer_request.submit',
            entity: 'developer_request',
            entityId: saved.id,
            newValue: {
                organizationName: saved.organizationName,
                intendedApp: saved.intendedApp,
                reason: saved.reason,
            },
        });

        return saved;
    }

    async listRequests(
        status?: DeveloperRequestStatus,
    ): Promise<DeveloperRequestItemDto[]> {
        const rows = await this.requestRepo.find({
            where: status ? { status } : {},
            order: { createdAt: 'DESC' },
        });
        if (rows.length === 0) {
            return [];
        }

        const userIds = Array.from(
            new Set(
                rows
                    .flatMap((r) => [r.userId, r.reviewedByUserId])
                    .filter((id): id is string => Boolean(id)),
            ),
        );

        const users =
            userIds.length > 0
                ? await this.userRepo.find({
                      where: { id: In(userIds) },
                      select: {
                          id: true,
                          email: true,
                          fullName: true,
                          avatarUrl: true,
                      },
                  })
                : [];
        const userMap = new Map(users.map((u) => [u.id, u]));

        const roleEntries = await Promise.all(
            Array.from(new Set(rows.map((r) => r.userId))).map(async (uid) => ({
                uid,
                roles: await this.rbacService.getUserRoleCodes(uid),
            })),
        );
        const roleMap = new Map(roleEntries.map((e) => [e.uid, e.roles]));

        return rows.map((row) => {
            const requester = userMap.get(row.userId);
            const reviewer = row.reviewedByUserId
                ? userMap.get(row.reviewedByUserId)
                : undefined;
            return {
                id: row.id,
                userId: row.userId,
                userEmail: requester?.email ?? null,
                userFullName: requester?.fullName ?? null,
                userAvatarUrl: requester?.avatarUrl ?? null,
                userRoles: roleMap.get(row.userId) ?? [],
                status: row.status,
                reason: row.reason,
                organizationName: row.organizationName,
                intendedApp: row.intendedApp,
                reviewedByUserId: row.reviewedByUserId,
                reviewedByEmail: reviewer?.email ?? null,
                reviewedAt: row.reviewedAt,
                reviewNote: row.reviewNote,
                createdAt: row.createdAt,
                updatedAt: row.updatedAt,
            };
        });
    }

    async getPendingCount(): Promise<{ count: number }> {
        const count = await this.requestRepo.count({
            where: { status: 'PENDING' },
        });
        return { count };
    }

    async approveRequest(
        requestId: string,
        reviewerId: string,
        dto?: ReviewDeveloperRequestDto,
    ): Promise<DeveloperRequest> {
        const request = await this.requestRepo.findOne({
            where: { id: requestId },
        });
        if (!request) {
            throw new NotFoundException('Developer request not found');
        }
        if (request.status !== 'PENDING') {
            throw new BadRequestException(
                `Request has already been ${request.status.toLowerCase()}.`,
            );
        }

        // Assign DEVELOPER role first so state stays consistent if role lookup fails
        await this.rbacService.assignRoleToUser(
            request.userId,
            'DEVELOPER',
            reviewerId,
        );

        let createdWorkspace: { id: string; slug: string; name: string } | null = null;
        if (request.organizationName?.trim() && this.tenantsService) {
            const workspaceName = request.organizationName.trim().slice(0, 120);
            const baseSlug = buildWorkspaceSlugFromName(workspaceName);
            const candidateSlugs = [
                baseSlug,
                `${baseSlug.slice(0, 42)}-${Date.now().toString(36).slice(-5)}`,
            ];
            for (const slug of candidateSlugs) {
                try {
                    const ws = await this.tenantsService.create(
                        {
                            name: workspaceName,
                            slug,
                            description: request.intendedApp
                                ? `Starter developer workspace for ${request.intendedApp}`
                                : 'Starter developer workspace',
                        },
                        request.userId,
                        ['DEVELOPER'],
                    );
                    createdWorkspace = { id: ws.id, slug: ws.slug, name: ws.name };
                    break;
                } catch (err) {
                    if (err instanceof ConflictException) {
                        continue;
                    }
                    break;
                }
            }
        }

        request.status = 'APPROVED';
        request.reviewedByUserId = reviewerId;
        request.reviewedAt = new Date();
        request.reviewNote = dto?.reviewNote?.trim() || null;
        const saved = await this.requestRepo.save(request);

        const baseApprovalMsg = createdWorkspace
            ? `Your Developer account is ready! Starter workspace "${createdWorkspace.name}" (${createdWorkspace.slug}) has been created for you as OWNER — you can now register your own apps.`
            : 'Your account now has DEVELOPER access — you can create your own workspaces, register OIDC apps, and manage API keys.';

        await this.notifications.notifyUser(request.userId, {
            type: 'DEVELOPER_REQUEST_APPROVED',
            title: 'Developer Account Approved',
            message: saved.reviewNote
                ? `${baseApprovalMsg} Note: ${saved.reviewNote}`
                : baseApprovalMsg,
            href: createdWorkspace ? '/tenants' : '/dashboard',
            metadata: {
                requestId: saved.id,
                reviewedByUserId: reviewerId,
                ...(createdWorkspace ? { workspace: createdWorkspace } : {}),
            },
        });

        void this.audit?.log({
            actorId: reviewerId,
            action: 'developer_request.approve',
            entity: 'developer_request',
            entityId: saved.id,
            newValue: {
                userId: saved.userId,
                grantedRole: 'DEVELOPER',
                createdWorkspaceSlug: createdWorkspace?.slug ?? null,
                reviewNote: saved.reviewNote,
            },
        });

        return saved;
    }

    async rejectRequest(
        requestId: string,
        reviewerId: string,
        dto?: ReviewDeveloperRequestDto,
    ): Promise<DeveloperRequest> {
        const request = await this.requestRepo.findOne({
            where: { id: requestId },
        });
        if (!request) {
            throw new NotFoundException('Developer request not found');
        }
        if (request.status !== 'PENDING') {
            throw new BadRequestException(
                `Request has already been ${request.status.toLowerCase()}.`,
            );
        }

        request.status = 'REJECTED';
        request.reviewedByUserId = reviewerId;
        request.reviewedAt = new Date();
        request.reviewNote = dto?.reviewNote?.trim() || null;
        const saved = await this.requestRepo.save(request);

        await this.notifications.notifyUser(request.userId, {
            type: 'DEVELOPER_REQUEST_REJECTED',
            title: 'Developer Account Request Rejected',
            message: saved.reviewNote
                ? `Reason: ${saved.reviewNote}`
                : 'Your developer access request was declined by an administrator.',
            href: '/account?tab=developer',
            metadata: {
                requestId: saved.id,
                reviewedByUserId: reviewerId,
            },
        });

        void this.audit?.log({
            actorId: reviewerId,
            action: 'developer_request.reject',
            entity: 'developer_request',
            entityId: saved.id,
            newValue: {
                userId: saved.userId,
                reviewNote: saved.reviewNote,
            },
        });

        return saved;
    }
}
