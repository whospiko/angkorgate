import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { SkipTransform } from '../common/decorators/skip-transform.decorator';
import { extractClientContext } from '../auth/utils/client-context.util';
import { InitialSetupDto } from '../system/dto/initial-setup.dto';
import { SetupStatusResponseDto } from '../system/dto/setup-status-response.dto';
import { BrandingResponseDto } from '../system/dto/branding-response.dto';
import { SetupConnectionTestDto, SetupConnectionTestResult } from './dto/setup-connection-test.dto';
import { SetupKubernetesSecretDto } from './dto/kubernetes-secret.dto';
import { SetupModeService } from './setup-mode.service';

@ApiTags('System Setup Mode')
@Controller()
export class SetupController {
    constructor(private readonly setupModeService: SetupModeService) {}

    @Get()
    @SkipTransform()
    @ApiOperation({ summary: 'Setup Mode health check probe' })
    @ApiResponse({ status: 200, description: 'Core is healthy and running in Setup Mode' })
    health() {
        return {
            status: 'ok',
            setupMode: true,
            cache: {
                provider: 'memory',
                connected: false,
                enabled: false,
                prefix: process.env.REDIS_KEY_PREFIX || 'angkorgate:',
            },
        };
    }

    @Get('system/setup-status')
    @ApiOperation({ summary: 'Return Setup Mode status and installer defaults' })
    @ApiResponse({ status: 200, type: SetupStatusResponseDto })
    getSetupStatus(): SetupStatusResponseDto {
        return this.setupModeService.getSetupStatus();
    }

    @Get('system/branding')
    @ApiOperation({ summary: 'Return default public branding during Setup Mode' })
    @ApiResponse({ status: 200, type: BrandingResponseDto })
    getBranding(): BrandingResponseDto {
        return this.setupModeService.getDefaultBranding();
    }

    @Get('system/auth-methods')
    @ApiOperation({ summary: 'Return public auth method flags during Setup Mode' })
    getPublicAuthMethods() {
        return this.setupModeService.getPublicAuthMethods();
    }

    @Get('system/maintenance')
    @ApiOperation({ summary: 'Return maintenance mode flag during Setup Mode' })
    getMaintenanceMode(): { maintenanceMode: boolean } {
        return { maintenanceMode: false };
    }

    @Post('system/setup/test-connection')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Test PostgreSQL, SQLite, or Redis connectivity during Setup Mode' })
    @ApiResponse({ status: 200, description: 'Connection probe result' })
    async testConnection(@Body() dto: SetupConnectionTestDto): Promise<SetupConnectionTestResult> {
        return this.setupModeService.testConnection(dto);
    }

    @Post('system/setup/test-kubernetes-secret')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({
        summary: 'Inspect & link a Kubernetes Secret (API, mounted volume, or pod env) during Setup Mode',
    })
    @ApiResponse({ status: 200, description: 'Safe masked Kubernetes Secret preview' })
    async testKubernetesSecret(@Body() dto: SetupKubernetesSecretDto) {
        return this.setupModeService.testKubernetesSecret(dto);
    }

    @Post('system/setup')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Complete initial setup, persist config, and switch to Live Mode' })
    @ApiResponse({ status: 200, description: 'Setup completed and Core switched to Live Mode' })
    async executeSetup(@Body() dto: InitialSetupDto, @Req() req: Request) {
        return this.setupModeService.completeSetup(dto, extractClientContext(req));
    }
}
