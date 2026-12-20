import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    ParseUUIDPipe,
    Patch,
    Post,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import type { AttendanceSource } from '../entities/attendance-log.entity';
import { UpdateAttendanceLogDto } from '../dto/attendance-policy.dto';
import { SchedulesService } from '../services/schedules.service';

export class AttendanceClockDto {
    @IsOptional()
    @IsString()
    @MaxLength(300)
    notes?: string;

    @IsOptional()
    @IsIn(['WEB', 'KIOSK', 'API'])
    source?: AttendanceSource;
}

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('employees')
export class RosterController {
    constructor(private readonly schedules: SchedulesService) {}

    @Get('roster')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get weekly/monthly team shift roster calendar' })
    @ApiQuery({ name: 'startDate', required: false, example: '2026-12-01' })
    @ApiQuery({ name: 'endDate', required: false, example: '2026-12-07' })
    @ApiQuery({ name: 'departmentCode', required: false })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    getRoster(
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('departmentCode') departmentCode?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const today = new Date();
        const start = startDate || today.toISOString().slice(0, 10);
        const defaultEnd = new Date(today.getTime() + 6 * 86_400_000).toISOString().slice(0, 10);
        return this.schedules.getTeamRoster(start, endDate || defaultEnd, departmentCode, appCode, actor);
    }

    @Get('attendance')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List recent attendance clock-in/out logs' })
    @ApiQuery({ name: 'employeeId', required: false })
    @ApiQuery({ name: 'limit', required: false })
    @ApiQuery({ name: 'startDate', required: false })
    @ApiQuery({ name: 'endDate', required: false })
    @ApiQuery({ name: 'includeDeleted', required: false })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by employee application client code (_global for shared)' })
    listAttendance(
        @Query('employeeId') employeeId?: string,
        @Query('limit') limit?: string,
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('includeDeleted') includeDeleted?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.schedules.listAttendance(
            employeeId,
            limit ? parseInt(limit, 10) : 50,
            startDate,
            endDate,
            includeDeleted === 'true',
            appCode,
            actor,
        );
    }

    @Patch('attendance/:logId')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Correct an attendance log entry with audit reason' })
    updateAttendance(
        @Param('logId', ParseUUIDPipe) logId: string,
        @Body() dto: UpdateAttendanceLogDto,
        @CurrentUser('id') actorId: string,
    ) {
        return this.schedules.updateAttendanceLog(logId, dto, actorId);
    }

    @Delete('attendance/:logId')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Soft delete an attendance log with actor tracking' })
    softDeleteAttendance(
        @Param('logId', ParseUUIDPipe) logId: string,
        @Body() body: { reason?: string },
        @CurrentUser('id') actorId: string,
    ) {
        return this.schedules.softDeleteAttendanceLog(logId, actorId, body?.reason);
    }

    @Post('attendance/:logId/restore')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Restore a soft-deleted attendance log' })
    restoreAttendance(
        @Param('logId', ParseUUIDPipe) logId: string,
        @CurrentUser('id') actorId: string,
    ) {
        return this.schedules.restoreAttendanceLog(logId, actorId);
    }

    @Get('attendance/summary')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get attendance summary (on-time, late, worked hours) for date range' })
    getAttendanceSummary(
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('employeeId') employeeId?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        const today = new Date();
        const start = startDate || new Date(today.getTime() - 29 * 86_400_000).toISOString().slice(0, 10);
        const end = endDate || today.toISOString().slice(0, 10);
        return this.schedules.getAttendanceSummary(start, end, employeeId, appCode, actor);
    }

    @Get('attendance/timesheet')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get monthly timesheet & overtime summary per employee' })
    getMonthlyTimesheet(
        @Query('month') month?: string,
        @Query('departmentCode') departmentCode?: string,
        @Query('employeeId') employeeId?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.schedules.getMonthlyTimesheet(month, departmentCode, employeeId, appCode, actor);
    }

    @Get('attendance/export')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Export attendance logs as CSV payload' })
    exportAttendanceCsv(
        @Query('startDate') startDate?: string,
        @Query('endDate') endDate?: string,
        @Query('employeeId') employeeId?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.schedules.exportAttendanceCsv(startDate, endDate, employeeId, appCode, actor);
    }

    @Post(':employeeId/attendance/clock-in')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Clock in an employee shift' })
    clockIn(
        @Param('employeeId', ParseUUIDPipe) employeeId: string,
        @Body() dto: AttendanceClockDto,
        @CurrentUser('id') actorId: string,
        @Req() req: Request,
    ) {
        const forwarded = req.headers['x-forwarded-for'];
        const rawIp = Array.isArray(forwarded)
            ? forwarded[0]
            : typeof forwarded === 'string'
            ? forwarded.split(',')[0]
            : req.ip || req.socket?.remoteAddress || null;
        return this.schedules.clockIn(employeeId, dto.notes, dto.source ?? 'WEB', actorId, {
            isSelfService: false,
            clientIp: rawIp?.trim() || null,
        });
    }

    @Post(':employeeId/attendance/clock-out')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Clock out an employee shift' })
    clockOut(
        @Param('employeeId', ParseUUIDPipe) employeeId: string,
        @Body() dto: AttendanceClockDto,
        @CurrentUser('id') actorId: string,
    ) {
        return this.schedules.clockOut(employeeId, dto.notes, actorId);
    }
}
