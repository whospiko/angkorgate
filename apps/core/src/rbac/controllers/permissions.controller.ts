import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Optional,
    Param,
    Post,
    Query,
    Req,
    UseGuards,
    UseInterceptors,
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiSecurity,
    ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AuditService } from '../../audit/services/audit.service';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { FieldProjectionInterceptor } from '../../common/interceptors/field-projection.interceptor';
import { PermissionsGuard } from '../guards/permissions.guard';
import { Permissions } from '../decorators/permissions.decorator';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { RbacService } from '../services/rbac.service';
import { BulkCreatePermissionsDto, CreatePermissionDto } from '../dto/create-permission.dto';
import { ImportRbacBundleDto } from '../dto/rbac-bundle.dto';
import { OverridePermissionDto } from '../dto/override-permission.dto';
import { TransferRbacWorkspaceDto } from '../dto/transfer-rbac-workspace.dto';

@ApiTags('RBAC - Permissions')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@UseInterceptors(FieldProjectionInterceptor)
@Controller('rbac')
export class PermissionsController {
    constructor(
        private readonly rbac: RbacService,
        @Optional() private readonly audit?: AuditService,
    ) { }

    private extractActor(req?: Request) {
        const actorId = (req as { user?: { id?: string } } | undefined)?.user?.id ?? null;
        const ipAddress = req ? extractClientContext(req).ip ?? null : null;
        return { actorId, ipAddress };
    }

    @Post('permissions')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new permission' })
    @ApiResponse({ status: 201, description: 'Permission created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 409, description: 'Permission code already exists' })
    async create(
        @Body() dto: CreatePermissionDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const created = await this.rbac.createPermission(dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.created',
            entity: 'permission',
            entityId: dto.code,
            newValue: {
                code: dto.code,
                appCode: dto.appCode ?? null,
                resource: dto.resource,
                action: dto.action,
            },
            ipAddress,
        });
        return created;
    }

    @Post('permissions/bulk')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Bulk create permissions idempotently (skips already-existing codes)' })
    @ApiResponse({ status: 201, description: 'Bulk permission creation summary returned' })
    async createBulk(
        @Body() dto: BulkCreatePermissionsDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const result = await this.rbac.createPermissionsBulk(dto.permissions, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.bulk_created',
            entity: 'permission',
            entityId: `bulk:${dto.permissions.length}`,
            newValue: { created: result.created, skipped: result.skipped },
            ipAddress,
        });
        return result;
    }

    @Get('permissions')
    @Permissions('permission:read')
    @ApiOperation({ summary: 'List all permissions (optionally filtered by appCode)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by appCode (use _global for platform-level permissions)' })
    @ApiResponse({ status: 200, description: 'List of permissions' })
    findAll(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.findAllPermissions(appCode, actor);
    }

    @Delete('permissions/:code')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a permission by code' })
    @ApiParam({ name: 'code', description: 'Permission code (e.g. clinic:patients:read)' })
    @ApiResponse({ status: 204, description: 'Permission deleted' })
    @ApiResponse({ status: 404, description: 'Permission not found' })
    async removePermission(
        @Param('code') code: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        await this.rbac.deletePermission(code, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.deleted',
            entity: 'permission',
            entityId: code,
            ipAddress,
        });
    }

    @Post('permissions/:code/transfer-workspace')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Transfer a permission to another workspace' })
    @ApiParam({ name: 'code', description: 'Permission code (e.g. clinic:patients:read)' })
    @ApiResponse({ status: 200, description: 'Permission transferred to target workspace' })
    @ApiResponse({ status: 403, description: 'System permission or lacks access to target workspace' })
    @ApiResponse({ status: 404, description: 'Permission or workspace not found' })
    async transferPermissionWorkspace(
        @Param('code') code: string,
        @Body() dto: TransferRbacWorkspaceDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.transferPermissionWorkspace(code, dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.workspace.transferred',
            entity: 'permission',
            entityId: code,
            oldValue: { tenantId: res.previousTenantId },
            newValue: {
                tenantId: res.targetTenantId,
                tenantSlug: res.targetTenantSlug,
                appCode: res.permission.appCode ?? null,
            },
            ipAddress,
        });
        return res;
    }

    @Get('export')
    @Permissions('permission:read')
    @ApiOperation({ summary: 'Export RBAC roles & permissions as portable JSON bundle' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter export by appCode (use _global for platform-level only)' })
    @ApiResponse({ status: 200, description: 'RBAC JSON bundle returned' })
    exportBundle(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.exportBundle(appCode, actor);
    }

    @Post('import')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Import RBAC permissions and custom roles idempotently from JSON' })
    @ApiResponse({ status: 200, description: 'RBAC JSON bundle imported' })
    async importBundle(
        @Body() dto: ImportRbacBundleDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const result = await this.rbac.importBundle(dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'rbac.imported',
            entity: 'rbac',
            entityId: `import:${dto.permissions?.length ?? 0}p:${dto.roles?.length ?? 0}r`,
            newValue: result,
            ipAddress,
        });
        return result;
    }

    @Get('permissions/:code')
    @Permissions('permission:read')
    @ApiOperation({ summary: 'Get single permission details by code' })
    @ApiParam({ name: 'code', description: 'Permission code (e.g. user:read)' })
    @ApiResponse({ status: 200, description: 'Permission details' })
    @ApiResponse({ status: 404, description: 'Permission not found' })
    findByCode(
        @Param('code') code: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.findPermissionByCodeOrFail(code, actor);
    }

    @Get('users/:userId/permissions')
    @Permissions('user:read')
    @ApiOperation({ summary: 'Get all effective permissions for a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of effective permissions for the user' })
    userPermissions(
        @Param('userId') userId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.getUserPermissionsForActor(userId, actor);
    }

    @Get('users/:userId/roles')
    @Permissions('user:read')
    @ApiOperation({ summary: 'Get all role codes assigned to a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of assigned role codes' })
    userRoles(
        @Param('userId') userId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.getUserRoleCodesForActor(userId, actor);
    }

    @Get('overrides/:userId')
    @Permissions('permission:read')
    @ApiOperation({ summary: 'Get all permission overrides for a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of user permission overrides' })
    getUserOverrides(
        @Param('userId') userId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.getUserOverrides(userId, actor);
    }

    @Post('overrides')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Set user-specific permission override (GRANT or REVOKE)' })
    @ApiResponse({ status: 204, description: 'Permission override set successfully' })
    @ApiResponse({ status: 404, description: 'User or permission not found' })
    async setOverride(
        @Body() dto: OverridePermissionDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.setUserPermissionOverride(
            dto.userId,
            dto.permissionCode,
            dto.effect,
            actor,
        );
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.override.set',
            entity: 'user',
            entityId: dto.userId,
            newValue: { permissionCode: dto.permissionCode, effect: dto.effect },
            ipAddress,
        });
        return res;
    }

    @Delete('overrides')
    @Permissions('permission:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Clear a user-specific permission override' })
    @ApiQuery({ name: 'userId', description: 'User UUID' })
    @ApiQuery({ name: 'permissionCode', description: 'Permission code' })
    @ApiResponse({ status: 204, description: 'Permission override cleared successfully' })
    async clearOverride(
        @Query('userId') userId: string,
        @Query('permissionCode') permissionCode: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.clearUserPermissionOverride(userId, permissionCode, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.override.removed',
            entity: 'user',
            entityId: userId,
            newValue: { permissionCode },
            ipAddress,
        });
        return res;
    }
}
