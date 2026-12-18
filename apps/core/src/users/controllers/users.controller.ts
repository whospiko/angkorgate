import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Inject,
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
} from "@nestjs/common";
import type { Request } from "express";
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiQuery,
    ApiResponse,
    ApiSecurity,
    ApiTags,
} from "@nestjs/swagger";
import { UsersService } from "../services/users.service";
import { UserInvitationService } from "../services/user-invitation.service";
import { CreateUserDto } from "../dto/create-user.dto";
import { InviteUserDto } from "../dto/invite-user.dto";
import { UserResponseDto } from "../dto/user-response.dto";
import { UpdateUserDto } from "../dto/update-user.dto";
import { QueryUsersDto } from "../dto/query-users.dto";
import { AdminResetPasswordDto } from "../dto/admin-reset-password.dto";
import { PermissionsGuard } from "../../rbac/guards/permissions.guard";
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { UnifiedAuthGuard } from "../../auth/guards/unified-auth.guard";
import { FieldProjectionInterceptor } from "../../common/interceptors/field-projection.interceptor";
import { Audit } from "../../audit/decorators/audit.decorator";
import { ApiOkEnvelope } from "../../common/dto/api-ok-response.decorator";
import { CurrentUser } from "../../auth/decorators/current-user.decorator";
import { extractClientContext } from "../../auth/utils/client-context.util";
import { RbacService } from "../../rbac/services/rbac.service";
import { UserAppAccessService } from "../../apps/user-app-access.service";
import { SetUserAppsDto } from "../../apps/dto/app-user-access.dto";
import { AuditService } from "../../audit/services/audit.service";

@ApiTags('Users')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@UseInterceptors(FieldProjectionInterceptor)
@Controller("users")
export class UsersController {

    @Inject()
    private readonly userService: UsersService;

    @Inject()
    private readonly rbacService: RbacService;

    @Inject()
    private readonly userInvitationService: UserInvitationService;

    @Inject()
    private readonly appAccessService: UserAppAccessService;

    @Optional()
    @Inject()
    private readonly audit?: AuditService;

    @Post()
    @HttpCode(HttpStatus.CREATED)
    @Permissions('user:write')
    @Audit('user.create')
    @ApiOperation({ summary: 'Create a new user' })
    @ApiResponse({ status: 201, description: 'User created successfully', type: UserResponseDto })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    create(
        @Body() dto: CreateUserDto,
        @CurrentUser('id') actorId?: string,
    ): Promise<UserResponseDto> {
        return this.userService.create(dto, actorId);
    }

    @Post('invite')
    @HttpCode(HttpStatus.CREATED)
    @Permissions('user:write')
    @Audit('user.invite')
    @ApiOperation({ summary: 'Invite a user by email with an onboarding link' })
    @ApiResponse({ status: 201, description: 'User invited and onboarding email dispatched' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 409, description: 'Active user with this email already exists' })
    invite(
        @Body() dto: InviteUserDto,
        @CurrentUser('id') actorId: string,
        @Req() req: Request,
    ) {
        const ctx = extractClientContext(req);
        return this.userInvitationService.inviteUser(dto, actorId, ctx.ip);
    }

    @Get()
    @Permissions('user:read')
    @ApiOperation({ summary: 'List users with filtering and pagination' })
    @ApiResponse({ status: 200, description: 'Paginated user list retrieved' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:read permission)' })
    async findAll(@Query() query: QueryUsersDto) {
        const result = await this.userService.findAll(query);
        const dataWithRoles = await Promise.all(
            result.data.map(async (u) => {
                const roles = await this.rbacService.getUserRoleCodes(u.id);
                return { ...u, roles };
            }),
        );
        return { ...result, data: dataWithRoles };
    }

    @Get(':id')
    @Permissions('user:read')
    @ApiOkEnvelope(UserResponseDto)
    @ApiOperation({ summary: 'Get user details by ID' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiQuery({ name: 'fields', required: false, description: 'Comma-separated fields for projection', example: 'id,email,fullName,roles' })
    @ApiResponse({ status: 200, description: 'User retrieved successfully', type: UserResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:read permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async findOne(
        @Param('id', ParseUUIDPipe) id: string,
    ): Promise<UserResponseDto> {
        const [user, roles] = await Promise.all([
            this.userService.findByIdOrFail(id),
            this.rbacService.getUserRoleCodes(id),
        ]);
        user.roles = roles;
        await this.userService.enrichProfileDetails([user]);
        return user;
    }

    @Get(':id/roles')
    @Permissions('user:read')
    @ApiOperation({ summary: 'Get assigned role codes for a user' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of role codes assigned to user' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:read permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async getRoles(@Param('id', ParseUUIDPipe) id: string): Promise<string[]> {
        await this.userService.findByIdOrFail(id);
        return this.rbacService.getUserRoleCodes(id);
    }

    @Get(':id/apps')
    @Permissions('user:read')
    @ApiOperation({ summary: 'Get applications assigned to a user' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'List of applications assigned to user' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:read permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async getApps(@Param('id', ParseUUIDPipe) id: string) {
        return this.appAccessService.getUserApps(id);
    }

    @Put(':id/apps')
    @Permissions('user:write')
    @ApiOperation({ summary: 'Set applications assigned to a user' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'User application assignments updated' })
    @ApiResponse({ status: 400, description: 'Unknown application code or validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    async setApps(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: SetUserAppsDto,
        @CurrentUser('id') actorId?: string,
        @Req() req?: Request,
    ) {
        const res = await this.appAccessService.setUserApps(
            id,
            dto.appCodes || [],
            actorId ?? null,
        );
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: actorId ?? null,
            action: 'user.apps.updated',
            entity: 'user',
            entityId: id,
            newValue: {
                appCodes: res.map((a) => a.appCode),
                appCount: res.length,
            },
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }

    @Patch(':id')
    @Permissions('user:write')
    @ApiOperation({ summary: 'Update user properties' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 200, description: 'User updated successfully', type: UserResponseDto })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateUserDto,
    ): Promise<UserResponseDto> {
        return this.userService.update(id, dto);
    }

    @Patch(':id/unlock')
    @Permissions('user:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Unlock a locked user account and reset failed attempts' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'User account unlocked successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    unlock(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.userService.unlock(id);
    }

    @Post(':id/reset-password')
    @Permissions('user:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Administratively reset user password and optionally enforce change on login' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'Password reset successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    resetPassword(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: AdminResetPasswordDto,
    ): Promise<void> {
        return this.userService.adminResetPassword(id, dto.newPassword, dto.mustChangePassword);
    }

    @Patch(':id/activate')
    @Permissions('user:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Activate a user account' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'User activated successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    activate(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.userService.setActive(id, true);
    }

    @Patch(':id/deactivate')
    @Permissions('user:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Deactivate a user account' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'User deactivated successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:write permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    deactivate(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.userService.setActive(id, false);
    }

    @Delete(':id')
    @Permissions('user:delete')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a user account' })
    @ApiParam({ name: 'id', description: 'User UUID' })
    @ApiResponse({ status: 204, description: 'User deleted successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks user:delete permission)' })
    @ApiResponse({ status: 404, description: 'User not found' })
    remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
        return this.userService.remove(id);
    }
}
