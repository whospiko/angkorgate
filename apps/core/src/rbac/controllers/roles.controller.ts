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
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { FieldProjectionInterceptor } from '../../common/interceptors/field-projection.interceptor';
import { PermissionsGuard } from '../guards/permissions.guard';
import { Permissions } from '../decorators/permissions.decorator';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { RbacService } from '../services/rbac.service';
import { CreateRoleDto } from '../dto/create-role.dto';
import { UpdateRoleDto } from '../dto/update-role.dto';
import { AssignRoleDto, BulkAssignRolesDto, UnassignRoleDto } from '../dto/assign-role.dto';
import { SetRolePermissionsDto } from '../dto/set-role-permissions.dto';
import { TransferRbacWorkspaceDto } from '../dto/transfer-rbac-workspace.dto';

@ApiTags('RBAC - Roles')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@UseInterceptors(FieldProjectionInterceptor)
@Controller('rbac/roles')
export class RolesController {
    constructor(
        private readonly rbac: RbacService,
        @Optional() private readonly audit?: AuditService,
    ) { }

    private extractActor(req?: Request) {
        const actorId = (req as { user?: { id?: string } } | undefined)?.user?.id ?? null;
        const ipAddress = req ? extractClientContext(req).ip ?? null : null;
        return { actorId, ipAddress };
    }

    @Post()
    @Permissions('role:write')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Create a new role' })
    @ApiResponse({ status: 201, description: 'Role created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 409, description: 'Role code already exists' })
    async create(
        @Body() dto: CreateRoleDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const role = await this.rbac.createRole(dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.created',
            entity: 'role',
            entityId: (role as { id?: string } | undefined)?.id ?? dto.code,
            newValue: { code: dto.code, name: dto.name, appCode: dto.appCode ?? null },
            ipAddress,
        });
        return role;
    }

    @Get()
    @Permissions('role:read')
    @ApiOperation({ summary: 'List all roles (optionally filtered by appCode)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by appCode (use _global for platform-level roles)' })
    @ApiResponse({ status: 200, description: 'List of roles' })
    findAll(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.findAllRoles(appCode, actor);
    }

    @Get(':id')
    @Permissions('role:read')
    @ApiOperation({ summary: 'Get role details by ID' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 200, description: 'Role details' })
    @ApiResponse({ status: 404, description: 'Role not found' })
    findOne(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.findRoleByIdOrFail(id, actor);
    }

    @Patch(':id')
    @Permissions('role:write')
    @ApiOperation({ summary: 'Update role details' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 200, description: 'Role updated successfully' })
    @ApiResponse({ status: 404, description: 'Role not found' })
    async update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateRoleDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const role = await this.rbac.updateRole(id, dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.updated',
            entity: 'role',
            entityId: id,
            newValue: { name: dto.name, appCode: dto.appCode },
            ipAddress,
        });
        return role;
    }

    @Delete(':id')
    @Permissions('role:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a role' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 204, description: 'Role deleted successfully' })
    @ApiResponse({ status: 404, description: 'Role not found' })
    async remove(
        @Param('id', ParseUUIDPipe) id: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.deleteRole(id, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.deleted',
            entity: 'role',
            entityId: id,
            ipAddress,
        });
        return res;
    }

    @Post(':id/transfer-workspace')
    @Permissions('role:write')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Transfer a custom role to another workspace' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 200, description: 'Role transferred to target workspace' })
    @ApiResponse({ status: 403, description: 'System role or lacks access to target workspace' })
    @ApiResponse({ status: 404, description: 'Role or workspace not found' })
    async transferWorkspace(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: TransferRbacWorkspaceDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.transferRoleWorkspace(id, dto, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.workspace.transferred',
            entity: 'role',
            entityId: id,
            oldValue: { tenantId: res.previousTenantId },
            newValue: {
                tenantId: res.targetTenantId,
                tenantSlug: res.targetTenantSlug,
                appCode: res.role.appCode ?? null,
            },
            ipAddress,
        });
        return res;
    }

    @Get(':id/permissions')
    @Permissions('role:read')
    @ApiOperation({ summary: 'Get all permission codes assigned to a role' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 200, description: 'List of permission codes assigned to the role' })
    @ApiResponse({ status: 404, description: 'Role not found' })
    getPermissions(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.rbac.getRolePermissions(id, actor);
    }

    @Put(':id/permissions')
    @Permissions('role:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Set permissions assigned to a role' })
    @ApiParam({ name: 'id', description: 'Role UUID' })
    @ApiResponse({ status: 204, description: 'Role permissions updated successfully' })
    @ApiResponse({ status: 404, description: 'Role not found' })
    async setPermissions(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() body: SetRolePermissionsDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.setRolePermissions(id, body.permissionCodes, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.permissions.updated',
            entity: 'role',
            entityId: id,
            newValue: { permissionCount: body.permissionCodes?.length ?? 0 },
            ipAddress,
        });
        return res;
    }

    @Post('assign')
    @Permissions('role:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Assign a single role to a user' })
    @ApiResponse({ status: 204, description: 'Role assigned successfully' })
    @ApiResponse({ status: 404, description: 'User or role not found' })
    async assign(
        @Body() dto: AssignRoleDto,
        @CurrentUser('id') currentUserId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const { actorId, ipAddress } = this.extractActor(req);
        const assignedBy = currentUserId ?? actorId ?? undefined;
        const res = await this.rbac.assignRoleToUser(dto.userId, dto.roleCode, assignedBy, actor);
        void this.audit?.log({
            actorId: assignedBy ?? null,
            action: 'role.assigned',
            entity: 'user',
            entityId: dto.userId,
            newValue: { roleCode: dto.roleCode },
            ipAddress,
        });
        return res;
    }

    @Post('unassign')
    @Permissions('role:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Unassign a role from a user' })
    @ApiResponse({ status: 204, description: 'Role unassigned successfully' })
    @ApiResponse({ status: 404, description: 'User or role not found' })
    async unassign(
        @Body() dto: UnassignRoleDto,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.rbac.revokeRoleFromUser(dto.userId, dto.roleCode, actor);
        const { actorId, ipAddress } = this.extractActor(req);
        void this.audit?.log({
            actorId,
            action: 'role.unassigned',
            entity: 'user',
            entityId: dto.userId,
            newValue: { roleCode: dto.roleCode },
            ipAddress,
        });
        return res;
    }

    @Put('assign-bulk')
    @Permissions('role:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Replace all roles assigned to a user' })
    @ApiResponse({ status: 204, description: 'User roles replaced successfully' })
    @ApiResponse({ status: 404, description: 'User or role not found' })
    async assignBulk(
        @Body() dto: BulkAssignRolesDto,
        @CurrentUser('id') currentUserId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const { actorId, ipAddress } = this.extractActor(req);
        const assignedBy = currentUserId ?? actorId ?? undefined;
        const res = await this.rbac.replaceUserRoles(dto.userId, dto.roleCodes, assignedBy, actor);
        void this.audit?.log({
            actorId: assignedBy ?? null,
            action: 'role.assigned_bulk',
            entity: 'user',
            entityId: dto.userId,
            newValue: { roleCodes: dto.roleCodes },
            ipAddress,
        });
        return res;
    }
}
