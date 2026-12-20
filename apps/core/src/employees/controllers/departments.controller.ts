import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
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
import { DepartmentsService } from '../services/departments.service';
import { CreateDepartmentDto } from '../dto/create-department.dto';
import { UpdateDepartmentDto } from '../dto/update-department.dto';

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('departments')
export class DepartmentsController {
    constructor(private readonly departments: DepartmentsService) { }

    @Post()
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Create a new department' })
    @ApiResponse({ status: 201, description: 'Department created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    create(
        @Body() dto: CreateDepartmentDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.departments.create(dto, actorId, actor);
    }

    @Get()
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List all departments' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    @ApiResponse({ status: 200, description: 'List of departments' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    findAll(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.findAll(appCode, actor);
    }

    @Get('tree')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get hierarchical department tree' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    @ApiResponse({ status: 200, description: 'Nested department hierarchy' })
    getTree(
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.getTree(appCode, actor);
    }

    @Get(':code')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get details of a single department by code' })
    @ApiParam({ name: 'code', description: 'Department code', example: 'CARDIOLOGY' })
    @ApiResponse({ status: 200, description: 'Department details' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Department not found' })
    findOne(
        @Param('code') code: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.findByCodeOrFail(code, actor);
    }

    @Patch(':code')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Update an existing department' })
    @ApiParam({ name: 'code', description: 'Department code', example: 'CARDIOLOGY' })
    @ApiResponse({ status: 200, description: 'Department updated successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Department not found' })
    update(
        @Param('code') code: string,
        @Body() dto: UpdateDepartmentDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.update(code, dto, actorId, actor);
    }

    @Delete(':code')
    @Permissions('employee:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a department' })
    @ApiParam({ name: 'code', description: 'Department code', example: 'CARDIOLOGY' })
    @ApiResponse({ status: 204, description: 'Department deleted successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Department not found' })
    remove(
        @Param('code') code: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.remove(code, actorId, actor);
    }

    @Post('seed/:template')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Seed standard department hierarchy from predefined template' })
    @ApiParam({ name: 'template', description: 'Industry template (e.g. clinic, hotel, pos)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Optional application client code to tag seeded units' })
    @ApiResponse({ status: 201, description: 'Departments seeded successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    async seed(
        @Param('template') template: string,
        @CurrentUser('id') actorId: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.departments.seedFromTemplate(template, actorId, appCode, actor);
    }
}
