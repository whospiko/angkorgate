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
    Query,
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
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { UnifiedAuthGuard } from '../../auth/guards/unified-auth.guard';
import { FieldProjectionInterceptor } from '../../common/interceptors/field-projection.interceptor';
import { ActorScope, type ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { EmployeesService } from '../services/employees.service';
import { CreateEmployeeDto } from '../dto/create-employee.dto';
import { UpdateEmployeeDto } from '../dto/update-employee.dto';
import { EmployeeResponseDto } from '../dto/employee-response.dto';
import { LinkEmployeeUserDto } from '../dto/link-employee-user.dto';
import { BulkImportEmployeesDto } from '../dto/bulk-import-employees.dto';
import { QueryEmployeesDto } from '../dto/query-employees.dto';

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('employees')
export class EmployeesController {
    constructor(private readonly employees: EmployeesService) { }

    @Post()
    @Permissions('employee:write')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Create a new employee profile' })
    @ApiResponse({ status: 201, description: 'Employee profile created successfully', type: EmployeeResponseDto })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:write permission)' })
    @ApiResponse({ status: 409, description: 'Employee code already exists' })
    create(
        @Body() dto: CreateEmployeeDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.employees.create(dto, actorId, actor);
    }

    @Get()
    @Permissions('employee:read')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'List employees with optional filtering, pagination, and field projection' })
    @ApiResponse({ status: 200, description: 'Paginated employee list' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:read permission)' })
    findAll(
        @Query() query: QueryEmployeesDto,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.findAll({
            status: query.status,
            employmentType: query.employmentType,
            departmentCode: query.departmentCode,
            jobTitleCode: query.jobTitleCode,
            appCode: query.appCode,
            search: query.search,
            page: query.page,
            limit: query.limit,
            actor,
        });
    }

    @Get('org-chart')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get hierarchical employee reporting org chart' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    @ApiResponse({ status: 200, description: 'Nested employee org chart' })
    getOrgChart(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.getOrgChart(appCode, actor);
    }

    @Get('export')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Export employees as CSV payload' })
    exportCsv(
        @Query('search') search?: string,
        @Query('status') status?: string,
        @Query('departmentId') departmentId?: string,
        @Query('employmentType') employmentType?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.exportCsv({ search, status, departmentId, employmentType, appCode, actor });
    }

    @Post('import')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Bulk import employees with optional duplicate skipping' })
    importBulk(
        @Body() dto: BulkImportEmployeesDto,
        @CurrentUser('id') actorId?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.importBulk(dto.rows, dto.skipDuplicates ?? true, actorId, actor);
    }

    @Get('by-user/:userId')
    @Permissions('employee:read')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Get employee profile linked to a user account UUID' })
    @ApiParam({ name: 'userId', description: 'User account UUID' })
    @ApiQuery({ name: 'fields', required: false, description: 'Comma-separated fields for projection', example: 'id,employeeCode,fullName,employmentStatus,employmentType' })
    @ApiResponse({ status: 200, description: 'Employee profile or null if unlinked', type: EmployeeResponseDto })
    async findByUserId(
        @Param('userId', ParseUUIDPipe) userId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.findByUserId(userId, actor);
    }

    @Get('by-code/:code')
    @Permissions('employee:read')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Get employee profile by unique employee code' })
    @ApiParam({ name: 'code', description: 'Employee code (e.g. EMP-0001)', example: 'EMP-0001' })
    @ApiQuery({ name: 'fields', required: false, description: 'Comma-separated fields for projection', example: 'id,employeeCode,fullName,employmentStatus,employmentType' })
    @ApiResponse({ status: 200, description: 'Employee profile retrieved', type: EmployeeResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:read permission)' })
    @ApiResponse({ status: 404, description: 'Employee not found' })
    async findByCode(
        @Param('code') code: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.findByCodeOrFail(code, actor);
    }

    @Get(':id')
    @Permissions('employee:read')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Get employee profile by UUID' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiQuery({ name: 'fields', required: false, description: 'Comma-separated fields for projection', example: 'id,employeeCode,fullName,employmentStatus,employmentType' })
    @ApiResponse({ status: 200, description: 'Employee profile retrieved', type: EmployeeResponseDto })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:read permission)' })
    @ApiResponse({ status: 404, description: 'Employee not found' })
    findOne(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.findByIdOrFail(id, actor);
    }

    @Get(':id/direct-reports')
    @Permissions('employee:read')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'List direct reports for a manager employee' })
    @ApiParam({ name: 'id', description: 'Manager Employee UUID' })
    @ApiQuery({ name: 'fields', required: false, description: 'Comma-separated fields for projection', example: 'id,employeeCode,fullName,employmentStatus' })
    @ApiResponse({ status: 200, description: 'List of direct reports', type: [EmployeeResponseDto] })
    getDirectReports(
        @Param('id', ParseUUIDPipe) id: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.getDirectReports(id, actor);
    }

    @Patch(':id')
    @Permissions('employee:write')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Update employee profile' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiResponse({ status: 200, description: 'Employee profile updated', type: EmployeeResponseDto })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:write permission)' })
    @ApiResponse({ status: 404, description: 'Employee not found' })
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateEmployeeDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.update(id, dto, actorId, actor);
    }

    @Patch(':id/user')
    @Permissions('employee:write')
    @UseInterceptors(FieldProjectionInterceptor)
    @ApiOperation({ summary: 'Link or unlink a user account to an employee profile' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiResponse({ status: 200, description: 'Employee user link updated', type: EmployeeResponseDto })
    linkUser(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: LinkEmployeeUserDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.linkUser(id, dto.userId ?? null, actorId, actor);
    }

    @Patch(':id/status/:status')
    @HttpCode(HttpStatus.NO_CONTENT)
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Update employee employment status' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiParam({ name: 'status', enum: ['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'], description: 'New employment status' })
    @ApiResponse({ status: 204, description: 'Employee status updated successfully' })
    @ApiResponse({ status: 400, description: 'Invalid employment status' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:write permission)' })
    @ApiResponse({ status: 404, description: 'Employee not found' })
    setStatus(
        @Param('id', ParseUUIDPipe) id: string,
        @Param('status') status: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.setStatus(id, status, actorId, actor);
    }

    @Delete(':id')
    @HttpCode(HttpStatus.NO_CONTENT)
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Soft delete employee profile' })
    @ApiParam({ name: 'id', description: 'Employee UUID' })
    @ApiResponse({ status: 204, description: 'Employee deleted successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden (lacks employee:write permission)' })
    @ApiResponse({ status: 404, description: 'Employee not found' })
    remove(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.employees.remove(id, actorId, actor);
    }
}
