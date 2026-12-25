import {
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { InAppNotificationsService } from '../services/in-app-notifications.service';

@ApiTags('Notifications')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard('jwt'))
@Controller('notifications')
export class NotificationsController {
    constructor(
        private readonly notifications: InAppNotificationsService,
    ) {}

    @Get()
    @ApiOperation({ summary: 'List in-app notifications for the current user' })
    @ApiQuery({ name: 'limit', required: false, type: Number })
    @ApiQuery({ name: 'unreadOnly', required: false, type: Boolean })
    list(
        @CurrentUser('id') userId: string,
        @Query('limit') limit?: string,
        @Query('unreadOnly') unreadOnly?: string,
    ) {
        return this.notifications.listForUser(userId, {
            limit: limit ? Number(limit) : 20,
            unreadOnly: unreadOnly === 'true',
        });
    }

    @Patch(':id/read')
    @ApiOperation({ summary: 'Mark a notification as read' })
    markRead(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') userId: string,
    ) {
        return this.notifications.markRead(userId, id);
    }

    @Post('read-all')
    @ApiOperation({ summary: 'Mark all notifications as read for the current user' })
    markAllRead(@CurrentUser('id') userId: string) {
        return this.notifications.markAllRead(userId);
    }
}
