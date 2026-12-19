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
    Req,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import {
    ApiBearerAuth,
    ApiOperation,
    ApiParam,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { AuditService } from '../../audit/services/audit.service';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { ApiKeysService, ResourceSchemaMeta } from '../services/api-keys.service';
import { CreateApiKeyDto } from '../dto/create-api-key.dto';
import { UpdateApiKeyDto } from '../dto/update-api-key.dto';
import {
    ApiKeyCreatedResponseDto,
    ApiKeyResponseDto,
} from '../dto/api-key-response.dto';

@ApiTags('API Keys & Developer Portal')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard('jwt'), PermissionsGuard)
@Controller('admin/api-keys')
export class ApiKeysController {
    constructor(
        private readonly apiKeysService: ApiKeysService,
        @Optional() private readonly audit?: AuditService,
    ) { }

    @Get('resources')
    @Permissions('apikey:read')
    @ApiOperation({ summary: 'Get catalog of exposed API resources and available schema fields' })
    @ApiResponse({ status: 200, description: 'List of resources and field metadata' })
    getResources(): ResourceSchemaMeta[] {
        return this.apiKeysService.getSchemaResources();
    }

    @Get()
    @Permissions('apikey:read')
    @ApiOperation({ summary: 'List all generated API keys' })
    @ApiResponse({ status: 200, type: [ApiKeyResponseDto] })
    findAll(
        @CurrentUser('id') userId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.apiKeysService.findAll(userId, actor);
    }

    @Get(':id')
    @Permissions('apikey:read')
    @ApiOperation({ summary: 'Get API key details by ID' })
    @ApiParam({ name: 'id', description: 'API Key UUID' })
    @ApiResponse({ status: 200, type: ApiKeyResponseDto })
    @ApiResponse({ status: 404, description: 'API Key not found' })
    findOne(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.apiKeysService.findByIdOrFail(id, actor);
    }

    @Post()
    @Permissions('apikey:write')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Generate a new API key with method and projection policies' })
    @ApiResponse({ status: 201, type: ApiKeyCreatedResponseDto })
    @ApiResponse({ status: 400, description: 'Validation failed' })
    async create(
        @Body() dto: CreateApiKeyDto,
        @CurrentUser('id') userId: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const created = await this.apiKeysService.create(dto, userId, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId,
            action: 'api_key.created',
            entity: 'api_key',
            entityId: (created as { id?: string } | undefined)?.id ?? null,
            newValue: { name: dto.name },
            ipAddress: ctx.ip ?? null,
        });
        return created;
    }

    @Patch(':id')
    @Permissions('apikey:write')
    @ApiOperation({ summary: 'Update API key policies (methods, field projections, expiry)' })
    @ApiParam({ name: 'id', description: 'API Key UUID' })
    @ApiResponse({ status: 200, type: ApiKeyResponseDto })
    @ApiResponse({ status: 404, description: 'API Key not found' })
    async update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateApiKeyDto,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const updated = await this.apiKeysService.update(id, dto, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'api_key.updated',
            entity: 'api_key',
            entityId: id,
            newValue: { name: dto.name },
            ipAddress: ctx.ip ?? null,
        });
        return updated;
    }

    @Post(':id/revoke')
    @Permissions('apikey:write')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Revoke an API key immediately' })
    @ApiParam({ name: 'id', description: 'API Key UUID' })
    @ApiResponse({ status: 200, type: ApiKeyResponseDto })
    async revoke(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const revoked = await this.apiKeysService.revoke(id, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'api_key.revoked',
            entity: 'api_key',
            entityId: id,
            ipAddress: ctx.ip ?? null,
        });
        return revoked;
    }

    @Delete(':id')
    @Permissions('apikey:delete')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete an API key permanently' })
    @ApiParam({ name: 'id', description: 'API Key UUID' })
    @ApiResponse({ status: 204, description: 'API Key deleted' })
    async remove(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') userId?: string,
        @Req() req?: Request,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const res = await this.apiKeysService.remove(id, actor);
        const ctx = req ? extractClientContext(req) : { ip: null };
        void this.audit?.log({
            actorId: userId ?? null,
            action: 'api_key.deleted',
            entity: 'api_key',
            entityId: id,
            ipAddress: ctx.ip ?? null,
        });
        return res;
    }
}
