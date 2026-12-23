import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Optional,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Put,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { StepUpService } from '../auth/services/step-up.service';
import { AuditService } from '../audit/services/audit.service';
import { extractClientContext } from '../auth/utils/client-context.util';
import { AppsService } from './apps.service';
import { AppSetting } from './entities/app-setting.entity';
import { CreateAppDto } from './dto/create-app.dto';
import { UpdateAppSettingsDto } from './dto/update-app-settings.dto';
import { SetAppUsersDto } from './dto/app-user-access.dto';
import { TransferAppWorkspaceDto } from './dto/transfer-app-workspace.dto';
import { ActorScope, type ActorRequestContext } from '../tenants/decorators/actor-scope.decorator';

const SECRET_MASK = '••••••••';

@ApiTags('Apps')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('admin/apps')
export class AppsController {
    constructor(
        private readonly apps: AppsService,
        @Optional() private readonly stepUp?: StepUpService,
        @Optional() private readonly audit?: AuditService,
    ) { }

    private maskApp(app: AppSetting) {
        return {
            ...app,
            clientSecret: app.clientSecret ? SECRET_MASK : null,
            secondaryClientSecret: app.secondaryClientSecret ? SECRET_MASK : null,
            hasClientSecret: Boolean(app.clientSecret),
            hasSecondaryClientSecret: Boolean(app.secondaryClientSecret),
        };
    }

    @Get()
    @Permissions('app:read')
    @ApiOperation({ summary: 'List all registered client applications (secrets masked)' })
    @ApiResponse({ status: 200, description: 'List of registered applications' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden - requires app:read permission' })
    async list(@ActorScope() actor: ActorRequestContext) {
        const list = await this.apps.findAll(actor);
        return list.map((app) => this.maskApp(app));
    }

    @Get(':code')
    @Permissions('app:read')
    @ApiOperation({ summary: 'Get application details by app code (secrets masked)' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Application settings retrieved successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async findOne(
        @Param('code') code: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        const app = await this.apps.findByCodeOrFail(code, actor);
        return this.maskApp(app);
    }

    @Get(':code/reveal-secret')
    @Permissions('app:read')
    @ApiOperation({ summary: 'Reveal client secret and secondary secret for an application (requires step-up verification)' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Client secrets returned' })
    @ApiResponse({ status: 403, description: 'Step-up verification required' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async revealSecret(
        @Param('code') code: string,
        @CurrentUser('id') userId: string,
        @Req() req: Request,
        @ActorScope() actor: ActorRequestContext,
    ) {
        const app = await this.apps.findByCodeOrFail(code, actor);
        await this.stepUp?.assertVerified(userId);
        const ctx = extractClientContext(req);
        void this.audit?.log({
            actorId: userId,
            action: 'app.secret.revealed',
            entity: 'app_setting',
            entityId: app.appCode,
            ipAddress: ctx.ip ?? null,
        });
        return {
            clientSecret: app.clientSecret ?? null,
            secondaryClientSecret: app.secondaryClientSecret ?? null,
            secondarySecretExpiresAt: app.secondarySecretExpiresAt ?? null,
        };
    }

    @Post()
    @Permissions('app:write')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Register a new client application' })
    @ApiResponse({ status: 201, description: 'Application registered successfully' })
    @ApiResponse({ status: 400, description: 'Validation failed or invalid format' })
    async create(
        @Body() dto: CreateAppDto,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const app = await this.apps.create(dto, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.created',
            entity: 'app_setting',
            entityId: dto.appCode,
            newValue: { appCode: dto.appCode, name: dto.name },
            ipAddress: ctx.ip ?? null,
        });
        return app;
    }

    @Patch(':code')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Update an existing application settings' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Application updated successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async update(
        @Param('code') code: string,
        @Body() dto: UpdateAppSettingsDto,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const app = await this.apps.update(code, dto, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.updated',
            entity: 'app_setting',
            entityId: code,
            newValue: { name: dto.name, appCode: code },
            ipAddress: ctx.ip ?? null,
        });
        return app;
    }

    @Delete(':code')
    @Permissions('app:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a registered application' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 204, description: 'Application deleted successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async remove(
        @Param('code') code: string,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.remove(code, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.deleted',
            entity: 'app_setting',
            entityId: code,
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Post(':code/regenerate-secret')
    @HttpCode(HttpStatus.OK)
    @Permissions('app:write')
    @ApiOperation({ summary: 'Regenerate client secret for an application with zero-downtime grace period' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiQuery({ name: 'gracePeriodHours', required: false, description: 'Hours before secondary secret expires', example: 24 })
    @ApiResponse({ status: 200, description: 'Client secret regenerated successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async regenerateSecret(
        @Param('code') code: string,
        @Query('gracePeriodHours') gracePeriodHours?: number,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const hours = gracePeriodHours ? Number(gracePeriodHours) : 24;
        const res = await this.apps.regenerateSecret(code, hours, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.secret.regenerated',
            entity: 'app_setting',
            entityId: code,
            newValue: { gracePeriodHours: hours },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Put(':code/scopes')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Update scopes assigned to an application' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Scopes assigned successfully' })
    async setScopes(
        @Param('code') code: string,
        @Body('scopeIds') scopeIds: string[],
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.setScopes(code, scopeIds || [], actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.scopes.updated',
            entity: 'app_setting',
            entityId: code,
            newValue: { scopeCount: (scopeIds || []).length },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Patch(':code/toggle')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Toggle application feature state (passwordLogin, oauth, registration)' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiQuery({ name: 'feature', required: false, enum: ['passwordLogin', 'oauth', 'registration'] })
    @ApiResponse({ status: 200, description: 'Application state toggled successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async toggle(
        @Param('code') code: string,
        @Query('feature') feature?: 'passwordLogin' | 'oauth' | 'registration',
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.toggleActive(code, feature, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'app.toggled',
            entity: 'app_setting',
            entityId: code,
            newValue: { feature: feature ?? 'isActive' },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Get(':code/users')
    @Permissions('app:read')
    @ApiOperation({ summary: 'List users assigned to an application' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Assigned users retrieved successfully' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async listUsers(
        @Param('code') code: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.apps.getAppUsers(code, actor);
    }

    @Put(':code/users')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Replace all users assigned to an application' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Assigned users updated successfully' })
    @ApiResponse({ status: 400, description: 'Unknown user IDs or invalid payload' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async setUsers(
        @Param('code') code: string,
        @Body() dto: SetAppUsersDto,
        @CurrentUser('id') actorId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.setAppUsers(code, dto.userIds || [], actorId ?? null, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: actorId ?? null,
            action: 'app.users.updated',
            entity: 'app_setting',
            entityId: code,
            newValue: {
                userIds: res.users.map((u) => u.id),
                userCount: res.users.length,
            },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Post(':code/users/:userId')
    @HttpCode(HttpStatus.OK)
    @Permissions('app:write')
    @ApiOperation({ summary: 'Assign a single user to an application (idempotent)' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'User assigned to application' })
    @ApiResponse({ status: 404, description: 'Application or user not found' })
    async assignUser(
        @Param('code') code: string,
        @Param('userId', ParseUUIDPipe) userId: string,
        @CurrentUser('id') actorId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.assignUserToApp(code, userId, actorId ?? null, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: actorId ?? null,
            action: 'app.user.assigned',
            entity: 'app_setting',
            entityId: code,
            newValue: { userId },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Delete(':code/users/:userId')
    @HttpCode(HttpStatus.NO_CONTENT)
    @Permissions('app:write')
    @ApiOperation({ summary: 'Revoke a user assignment from an application' })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'User access revoked' })
    @ApiResponse({ status: 404, description: 'Application not found' })
    async revokeUser(
        @Param('code') code: string,
        @Param('userId', ParseUUIDPipe) userId: string,
        @CurrentUser('id') actorId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        await this.apps.removeUserFromApp(code, userId, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: actorId ?? null,
            action: 'app.user.revoked',
            entity: 'app_setting',
            entityId: code,
            oldValue: { userId },
            ipAddress: ctx.ip ?? null,
        });
    }

    @Post(':code/transfer-workspace')
    @HttpCode(HttpStatus.OK)
    @Permissions('app:write')
    @ApiOperation({
        summary: 'Transfer only this application registration to another workspace',
    })
    @ApiParam({ name: 'code', description: 'Application code', example: 'clinic-prod' })
    @ApiResponse({ status: 200, description: 'Application transferred to target workspace' })
    @ApiResponse({ status: 403, description: 'Forbidden - lacks access to app or target workspace' })
    @ApiResponse({ status: 404, description: 'Application or target workspace not found' })
    async transferWorkspace(
        @Param('code') code: string,
        @Body() dto: TransferAppWorkspaceDto,
        @CurrentUser('id') actorId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apps.transferWorkspace(code, dto.targetTenantId, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: actorId ?? null,
            action: 'app.workspace.transferred',
            entity: 'app_setting',
            entityId: code,
            oldValue: { tenantId: res.previousTenantId },
            newValue: { tenantId: res.targetTenantId, tenantSlug: res.targetTenantSlug },
            ipAddress: ctx.ip ?? null,
        });
        return {
            ...res,
            app: this.maskApp(res.app),
        };
    }
}
