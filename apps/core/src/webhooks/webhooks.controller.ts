import {
    Body,
    Controller,
    Delete,
    Get,
    HttpCode,
    HttpStatus,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UnifiedAuthGuard } from '../auth/guards/unified-auth.guard';
import { Permissions } from '../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { CreateWebhookEndpointDto, UpdateWebhookEndpointDto } from './dto/webhooks.dto';
import { ActorScope, type ActorRequestContext } from '../tenants/decorators/actor-scope.decorator';
import { WebhooksService } from './webhooks.service';

@ApiTags('Webhooks')
@ApiBearerAuth('bearerAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('webhooks')
export class WebhooksController {
    constructor(private readonly webhooks: WebhooksService) {}

    @Get()
    @Permissions('app:read')
    @ApiOperation({ summary: 'List configured HR & ERP webhook endpoints' })
    listEndpoints(@ActorScope() actor: ActorRequestContext) {
        return this.webhooks.listEndpoints(actor);
    }

    @Post()
    @Permissions('app:write')
    @ApiOperation({ summary: 'Create a signed HR/ERP webhook endpoint' })
    createEndpoint(
        @Body() dto: CreateWebhookEndpointDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.createEndpoint(dto, actorId, actor);
    }

    @Patch(':id')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Update a webhook endpoint' })
    updateEndpoint(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateWebhookEndpointDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.updateEndpoint(id, dto, actorId, actor);
    }

    @Delete(':id')
    @Permissions('app:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a webhook endpoint' })
    deleteEndpoint(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.deleteEndpoint(id, actorId, actor);
    }

    @Get(':id/deliveries')
    @Permissions('app:read')
    @ApiOperation({ summary: 'List recent webhook delivery outbox records' })
    listDeliveries(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.listDeliveries(id, 30, actor);
    }

    @Post(':id/test')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Send a signed test webhook event' })
    testEndpoint(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.testEndpoint(id, actor);
    }

    @Post('deliveries/:deliveryId/retry')
    @Permissions('app:write')
    @ApiOperation({ summary: 'Retry a failed webhook delivery' })
    retryDelivery(
        @Param('deliveryId', ParseUUIDPipe) deliveryId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.webhooks.retryDelivery(deliveryId, actor);
    }
}
