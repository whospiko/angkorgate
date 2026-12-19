import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Patch,
    Post,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { TenantsService } from './tenants.service';
import {
    AddTenantMemberDto,
    CreateTenantDto,
    UpdateTenantDto,
    UpdateTenantMemberDto,
} from './dto/tenants.dto';

@ApiTags('Workspaces & Multi-Tenancy')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard('jwt'))
@Controller('tenants')
export class TenantsController {
    constructor(private readonly tenants: TenantsService) {}

    @Get()
    @ApiOperation({ summary: 'List workspaces accessible to the current user' })
    list(@CurrentUser('id') userId: string, @CurrentUser('roles') roles: string[]) {
        return this.tenants.listForActor(userId, roles || []);
    }

    @Post()
    @ApiOperation({ summary: 'Create a new isolated tenant workspace' })
    create(
        @Body() dto: CreateTenantDto,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.create(dto, userId, roles || []);
    }

    @Get(':idOrSlug')
    @ApiOperation({ summary: 'Get details of a specific workspace' })
    async findOne(
        @Param('idOrSlug') idOrSlug: string,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        const tenant = await this.tenants.findByRefOrFail(idOrSlug);
        const memberRole = await this.tenants.assertTenantMemberOrOwner(
            tenant,
            userId,
            roles || [],
        );
        return { ...tenant, memberRole };
    }

    @Patch(':idOrSlug')
    @ApiOperation({ summary: 'Update workspace name, status, or registration settings' })
    update(
        @Param('idOrSlug') idOrSlug: string,
        @Body() dto: UpdateTenantDto,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.update(idOrSlug, dto, userId, roles || []);
    }

    @Delete(':idOrSlug')
    @ApiOperation({ summary: 'Delete a non-default workspace (owner or platform admin)' })
    remove(
        @Param('idOrSlug') idOrSlug: string,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.remove(idOrSlug, userId, roles || []);
    }

    @Get(':idOrSlug/members')
    @ApiOperation({ summary: 'List workspace team members and roles' })
    listMembers(
        @Param('idOrSlug') idOrSlug: string,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.listMembers(idOrSlug, userId, roles || []);
    }

    @Post(':idOrSlug/members')
    @ApiOperation({ summary: 'Add or update a member inside this workspace' })
    addMember(
        @Param('idOrSlug') idOrSlug: string,
        @Body() dto: AddTenantMemberDto,
        @CurrentUser('id') userId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.addMember(idOrSlug, dto, userId, roles || []);
    }

    @Patch(':idOrSlug/members/:userId')
    @ApiOperation({ summary: 'Update workspace member role' })
    updateMemberRole(
        @Param('idOrSlug') idOrSlug: string,
        @Param('userId') memberUserId: string,
        @Body() dto: UpdateTenantMemberDto,
        @CurrentUser('id') actorId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.updateMemberRole(
            idOrSlug,
            memberUserId,
            dto,
            actorId,
            roles || [],
        );
    }

    @Delete(':idOrSlug/members/:userId')
    @ApiOperation({ summary: 'Remove a member from this workspace' })
    removeMember(
        @Param('idOrSlug') idOrSlug: string,
        @Param('userId') memberUserId: string,
        @CurrentUser('id') actorId: string,
        @CurrentUser('roles') roles: string[],
    ) {
        return this.tenants.removeMember(idOrSlug, memberUserId, actorId, roles || []);
    }
}
