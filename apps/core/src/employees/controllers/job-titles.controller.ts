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
import { JobTitlesService } from '../services/job-titles.service';
import { CreateJobTitleDto } from '../dto/create-job-title.dto';
import { UpdateJobTitleDto } from '../dto/update-job-title.dto';

@ApiTags('Employees')
@ApiBearerAuth('bearerAuth')
@ApiSecurity('apiKeyAuth')
@UseGuards(UnifiedAuthGuard, PermissionsGuard)
@Controller('job-titles')
export class JobTitlesController {
    constructor(private readonly jobTitles: JobTitlesService) { }

    @Post()
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Create a new job title' })
    @ApiResponse({ status: 201, description: 'Job title created successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    create(
        @Body() dto: CreateJobTitleDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor: ActorRequestContext,
    ) {
        return this.jobTitles.create(dto, actorId, actor);
    }

    @Get()
    @Permissions('employee:read')
    @ApiOperation({ summary: 'List job titles with optional category or appCode filtering' })
    @ApiQuery({ name: 'category', required: false, description: 'Filter by category (CLINIC, HOTEL, POS, GENERAL)' })
    @ApiQuery({ name: 'appCode', required: false, description: 'Filter by application client code (_global for shared)' })
    @ApiResponse({ status: 200, description: 'List of job titles' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    findAll(
        @Query('category') category?: string,
        @Query('appCode') appCode?: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.jobTitles.findAll(category, appCode, actor);
    }

    @Get(':code')
    @Permissions('employee:read')
    @ApiOperation({ summary: 'Get details of a single job title by code' })
    @ApiParam({ name: 'code', description: 'Job title code', example: 'CHIEF_PHYSICIAN' })
    @ApiResponse({ status: 200, description: 'Job title details' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Job title not found' })
    findOne(
        @Param('code') code: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.jobTitles.findByCodeOrFail(code, actor);
    }

    @Patch(':code')
    @Permissions('employee:write')
    @ApiOperation({ summary: 'Update an existing job title' })
    @ApiParam({ name: 'code', description: 'Job title code', example: 'CHIEF_PHYSICIAN' })
    @ApiResponse({ status: 200, description: 'Job title updated successfully' })
    @ApiResponse({ status: 400, description: 'Validation error' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Job title not found' })
    update(
        @Param('code') code: string,
        @Body() dto: UpdateJobTitleDto,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.jobTitles.update(code, dto, actorId, actor);
    }

    @Delete(':code')
    @Permissions('employee:write')
    @HttpCode(HttpStatus.NO_CONTENT)
    @ApiOperation({ summary: 'Delete a job title' })
    @ApiParam({ name: 'code', description: 'Job title code', example: 'CHIEF_PHYSICIAN' })
    @ApiResponse({ status: 204, description: 'Job title deleted successfully' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 403, description: 'Forbidden' })
    @ApiResponse({ status: 404, description: 'Job title not found' })
    remove(
        @Param('code') code: string,
        @CurrentUser('id') actorId: string,
        @ActorScope() actor?: ActorRequestContext,
    ) {
        return this.jobTitles.remove(code, actorId, actor);
    }
}
