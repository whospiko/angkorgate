import {
    Body,
    Controller,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { Roles } from '../../rbac/decorators/roles.decorator';
import { RolesGuard } from '../../rbac/guards/roles.guard';
import {
    ListDeveloperRequestsQueryDto,
    ReviewDeveloperRequestDto,
    SubmitDeveloperRequestDto,
} from '../dto/developer-requests.dto';
import { DeveloperRequestsService } from '../services/developer-requests.service';

@ApiTags('Developer Requests')
@ApiBearerAuth('bearerAuth')
@UseGuards(AuthGuard('jwt'))
@Controller('developer-requests')
export class DeveloperRequestsController {
    constructor(
        private readonly developerRequests: DeveloperRequestsService,
    ) {}

    @Get('me')
    @ApiOperation({ summary: 'Get current user developer access status and requests' })
    getMyStatus(@CurrentUser('id') userId: string) {
        return this.developerRequests.getMyStatus(userId);
    }

    @Post()
    @ApiOperation({ summary: 'Request Developer account upgrade for the current user' })
    submit(
        @CurrentUser('id') userId: string,
        @Body() dto: SubmitDeveloperRequestDto,
    ) {
        return this.developerRequests.submitRequest(userId, dto);
    }

    @Get('pending-count')
    @UseGuards(RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @ApiOperation({ summary: 'Get count of pending developer account requests' })
    getPendingCount() {
        return this.developerRequests.getPendingCount();
    }

    @Get()
    @UseGuards(RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @ApiOperation({ summary: 'List all developer account requests for admin review' })
    list(@Query() query: ListDeveloperRequestsQueryDto) {
        return this.developerRequests.listRequests(query.status);
    }

    @Post(':id/approve')
    @UseGuards(RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @ApiOperation({ summary: 'Approve a pending developer request and grant DEVELOPER role' })
    approve(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') reviewerId: string,
        @Body() dto: ReviewDeveloperRequestDto,
    ) {
        return this.developerRequests.approveRequest(id, reviewerId, dto);
    }

    @Post(':id/reject')
    @UseGuards(RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @ApiOperation({ summary: 'Reject a pending developer request and notify the requester' })
    reject(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') reviewerId: string,
        @Body() dto: ReviewDeveloperRequestDto,
    ) {
        return this.developerRequests.rejectRequest(id, reviewerId, dto);
    }
}
