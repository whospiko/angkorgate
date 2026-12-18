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
} from '@nestjs/common';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { AuditService } from '../../audit/services/audit.service';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { RbacService } from '../services/rbac.service';
import { BulkCreatePermissionsDto, CreatePermissionDto } from '../dto/create-permission.dto';
import { ImportRbacBundleDto } from '../dto/rbac-bundle.dto';
import { OverridePermissionDto } from '../dto/override-permission.dto';

@ApiTags('RBAC - Permissions')
@ApiBearerAuth('bearerAuth')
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
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new permission' })
    @ApiResponse({ status: 201, description: 'Permission created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 409, description: 'Permission code already exists' })
    async create(@Body() dto: CreatePermissionDto, @Req() req?: Request) {
        const created = await this.rbac.createPermission(dto);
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
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Bulk create permissions idempotently (skips already-existing codes)' })
    @ApiResponse({ status: 201, description: 'Bulk permission creation summary returned' })
    async createBulk(@Body() dto: BulkCreatePermissionsDto, @Req() req?: Request) {
        const result = await this.rbac.createPermissionsBulk(dto.permissions);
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
    @ApiOperation({ summary: 'List all permissions (optionally filtered by appCode)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by appCode (use _global for platform-level permissions)' })
    @ApiResponse({ status: 200, description: 'List of permissions' })
    findAll(@Query('appCode') appCode?: string) {
        return this.rbac.findAllPermissions(appCode);
    }

    @Delete('permissions/:code')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a permission by code' })
    @ApiParam({ name: 'code', description: 'Permission code (e.g. clinic:patients:read)' })
    @ApiResponse({ status: 204, description: 'Permission deleted' })
    @ApiResponse({ status: 404, description: 'Permission not found' })
    async removePermission(@Param('code') code: string, @Req() req?: Request) {
        await this.rbac.deletePermission(code);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'permission.deleted',
            entity: 'permission',
            entityId: code,
            ipAddress,
        });
    }

    @Get('export')
    @ApiOperation({ summary: 'Export RBAC roles & permissions as portable JSON bundle' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter export by appCode (use _global for platform-level only)' })
    @ApiResponse({ status: 200, description: 'RBAC JSON bundle returned' })
    exportBundle(@Query('appCode') appCode?: string) {
        return this.rbac.exportBundle(appCode);
    }

    @Post('import')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Import RBAC permissions and custom roles idempotently from JSON' })
    @ApiResponse({ status: 200, description: 'RBAC JSON bundle imported' })
    async importBundle(@Body() dto: ImportRbacBundleDto, @Req() req?: Request) {
        const result = await this.rbac.importBundle(dto);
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
    @ApiOperation({ summary: 'Get single permission details by code' })
    @ApiParam({ name: 'code', description: 'Permission code (e.g. user:read)' })
    @ApiResponse({ status: 200, description: 'Permission details' })
    @ApiResponse({ status: 404, description: 'Permission not found' })
    findByCode(@Param('code') code: string) {
        return this.rbac.findPermissionByCodeOrFail(code);
    }

    @Get('users/:userId/permissions')
    @ApiOperation({ summary: 'Get all effective permissions for a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of effective permissions for the user' })
    userPermissions(@Param('userId') userId: string) {
        return this.rbac.getUserPermissions(userId);
    }

    @Get('users/:userId/roles')
    @ApiOperation({ summary: 'Get all role codes assigned to a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of assigned role codes' })
    userRoles(@Param('userId') userId: string) {
        return this.rbac.getUserRoleCodes(userId);
    }

    @Get('overrides/:userId')
    @ApiOperation({ summary: 'Get all permission overrides for a user' })
    @ApiParam({ name: 'userId', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of user permission overrides' })
    getUserOverrides(@Param('userId') userId: string) {
        return this.rbac.getUserOverrides(userId);
    }

    @Post('overrides')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Set user-specific permission override (GRANT or REVOKE)' })
    @ApiResponse({ status: 204, description: 'Permission override set successfully' })
    @ApiResponse({ status: 404, description: 'User or permission not found' })
    async setOverride(@Body() dto: OverridePermissionDto, @Req() req?: Request) {
        const res = await this.rbac.setUserPermissionOverride(
            dto.userId,
            dto.permissionCode,
            dto.effect,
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
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Clear a user-specific permission override' })
    @ApiQuery({ name: 'userId', description: 'User UUID' })
    @ApiQuery({ name: 'permissionCode', description: 'Permission code' })
    @ApiResponse({ status: 204, description: 'Permission override cleared successfully' })
    async clearOverride(
        @Query('userId') userId: string,
        @Query('permissionCode') permissionCode: string,
        @Req() req?: Request,
    ) {
        const res = await this.rbac.clearUserPermissionOverride(userId, permissionCode);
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
