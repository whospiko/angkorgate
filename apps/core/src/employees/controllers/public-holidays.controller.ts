import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Post,
    Query,
    UseGuards,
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
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { PublicHolidaysService } from '../services/public-holidays.service';
import { CreatePublicHolidayDto } from '../dto/public-holiday.dto';

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('employees/holidays')
export class PublicHolidaysController {
    constructor(private readonly holidays: PublicHolidaysService) { }

    @Get()
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List public holidays' })
    @ApiQuery({ name: 'year', required: false, description: 'Optional year filter (e.g. 2026)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    @ApiResponse({ status: 200, description: 'List of public holidays' })
    findAll(
        @Query('year') year?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.holidays.findAll(year ? parseInt(year, 10) : undefined, appCode, actor);
    }

    @Post()
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Create a public holiday' })
    @ApiResponse({ status: 201, description: 'Public holiday created' })
    create(
        @Body() dto: CreatePublicHolidayDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.holidays.create(dto, actorId, actor);
    }

    @Delete(':id')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Delete a public holiday' })
    @ApiParam({ name: 'id', description: 'Public Holiday UUID' })
    @ApiResponse({ status: 200, description: 'Public holiday deleted' })
    remove(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.holidays.remove(id, actorId, actor);
    }
}
