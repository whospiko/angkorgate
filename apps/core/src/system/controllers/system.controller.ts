import {
    Body,
    Controller,
    Delete,
    ForbiddenException,
    Get,
    HttpCode,
    HttpStatus,
    Optional,
    Param,
    Patch,
    Post,
    Put,
    Query,
    Req,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { type Request } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { SystemService } from '../services/system.service';
import { RuntimeConfigService, RuntimeSettingView } from '../services/runtime-config.service';
import { TelegramAlertService } from '../services/telegram-alert.service';
import { MailService } from '../../notifications/services/mail.service';
import { SmsService } from '../../notifications/services/sms.service';
import {
    DevOutboxChannel,
    DevOutboxMessage,
    DevOutboxService,
} from '../../notifications/services/dev-outbox.service';
import { AuditService } from '../../audit/services/audit.service';
import { CacheService } from '../../cache/cache.service';
import {
    TestMailConfigDto,
    TestSmsConfigDto,
    TestTelegramConfigDto,
    UpdateRuntimeConfigDto,
} from '../dto/runtime-config.dto';
import { SetupStatusResponseDto } from '../dto/setup-status-response.dto';
import { SetupKubernetesSecretDto } from '../../setup/dto/kubernetes-secret.dto';
import { InitialSetupDto } from '../dto/initial-setup.dto';
import { UpdateBrandingDto } from '../dto/update-branding.dto';
import { BrandingResponseDto } from '../dto/branding-response.dto';
import { PermissionsGuard } from '../../rbac/guards/permissions.guard';
import { Permissions } from '../../rbac/decorators/permissions.decorator';
import { RolesGuard } from '../../rbac/guards/roles.guard';
import { Roles } from '../../rbac/decorators/roles.decorator';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { type AuthenticatedUser, type JwtPayload } from '../../auth/interfaces/jwt-payload.interface';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { StepUpService } from '../../auth/services/step-up.service';

@ApiTags('System Setup & Content Management')
@Controller('system')
export class SystemController {
    constructor(
        private readonly systemService: SystemService,
        private readonly runtimeConfig: RuntimeConfigService,
        private readonly telegramAlert: TelegramAlertService,
        private readonly mailService: MailService,
        private readonly smsService: SmsService,
        private readonly devOutbox: DevOutboxService,
        private readonly auditService: AuditService,
        @Optional()
        private readonly cacheService?: CacheService,
        @Optional()
        private readonly stepUp?: StepUpService,
        @Optional()
        @InjectDataSource()
        private readonly dataSource?: DataSource,
    ) { }

    @Get('setup-status')
    @ApiOperation({ summary: 'Check if the instance has been initialized and configured' })
    @ApiResponse({ status: 200, type: SetupStatusResponseDto })
    async getSetupStatus(): Promise<SetupStatusResponseDto> {
        return this.systemService.getSetupStatus();
    }

    @Post('setup')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Execute first-time setup: create super-admin and configure branding' })
    @ApiResponse({ status: 200, description: 'Setup completed successfully and session initialized' })
    @ApiResponse({ status: 403, description: 'Setup has already been completed' })
    async executeSetup(
        @Body() dto: InitialSetupDto,
        @Req() req: Request,
    ) {
        return this.systemService.executeInitialSetup(dto, extractClientContext(req));
    }

    @Post('setup/test-connection')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Test DB/Redis connection (disabled once running in live mode)' })
    @ApiResponse({ status: 403, description: 'Connection testing is permanently disabled outside Setup Mode' })
    async testSetupConnection(): Promise<never> {
        throw new ForbiddenException(
            'Connection testing is only available during initial setup mode.',
        );
    }

    @Get('branding')
    @ApiOperation({ summary: 'Retrieve public application branding & content settings' })
    @ApiResponse({ status: 200, type: BrandingResponseDto })
    async getBranding(): Promise<BrandingResponseDto> {
        return this.systemService.getBranding();
    }

    @Get('auth-methods')
    @ApiOperation({ summary: 'Retrieve public enabled/disabled status for auth methods and registration policy' })
    @ApiQuery({ name: 'app', required: false, description: 'Optional client appCode to resolve app-specific auth and registration flags' })
    async getPublicAuthMethods(@Query('app') appCode?: string): Promise<{
        passkeyEnabled: boolean;
        magicLinkEnabled: boolean;
        emailOtpEnabled: boolean;
        smsOtpEnabled: boolean;
        registrationEnabled: boolean;
        emailVerificationRequired: boolean;
        app: {
            appCode: string;
            name: string;
            description: string | null;
            homeUrl: string | null;
            passwordLoginEnabled: boolean;
            registrationEnabled: boolean;
            emailVerificationRequired: boolean;
            oauthEnabled: boolean;
            enabledProviders: string[];
            autoAssignOnRegister: boolean;
        } | null;
    }> {
        const branding = await this.systemService.getBranding();
        let app: AppSetting | null = null;
        const normalizedAppCode = appCode?.trim();
        if (normalizedAppCode && this.dataSource) {
            try {
                app = await this.dataSource
                    .getRepository(AppSetting)
                    .findOne({ where: { appCode: normalizedAppCode } });
            } catch {
                app = null;
            }
        }

        let tenant: Tenant | null = null;
        if (app?.tenantId && this.dataSource) {
            try {
                tenant = await this.dataSource
                    .getRepository(Tenant)
                    .findOne({ where: { id: app.tenantId } });
            } catch {
                tenant = null;
            }
        }
        const workspaceAllowsRegister = tenant
            ? Boolean(tenant.isActive) && tenant.allowSelfRegistration !== false
            : true;
        const effectiveRegistrationEnabled = Boolean(
            workspaceAllowsRegister &&
                (app ? app.registrationEnabled : branding.allowSelfRegistration),
        );

        return {
            passkeyEnabled: this.runtimeConfig.getBoolean('WEBAUTHN_ENABLED', false),
            magicLinkEnabled: this.runtimeConfig.getBoolean('PASSWORDLESS_MAGIC_LINK_ENABLED', false),
            emailOtpEnabled: this.runtimeConfig.getBoolean('PASSWORDLESS_EMAIL_OTP_ENABLED', false),
            smsOtpEnabled: this.runtimeConfig.getBoolean('PASSWORDLESS_SMS_OTP_ENABLED', false),
            registrationEnabled: effectiveRegistrationEnabled,
            emailVerificationRequired: app
                ? app.emailVerificationRequired
                : branding.requireEmailVerificationOnRegister,
            app: app
                ? {
                      appCode: app.appCode,
                      name: app.name,
                      description: app.description ?? null,
                      homeUrl: app.homeUrl ?? app.rootUrl ?? null,
                      passwordLoginEnabled: app.passwordLoginEnabled,
                      registrationEnabled: effectiveRegistrationEnabled,
                      emailVerificationRequired: app.emailVerificationRequired,
                      oauthEnabled: app.oauthEnabled,
                      enabledProviders: app.enabledProviders ?? [],
                      autoAssignOnRegister: app.autoAssignOnRegister ?? true,
                  }
                : null,
        };
    }

    private resolveActorId(user: AuthenticatedUser | JwtPayload): string {
        return (user as AuthenticatedUser).id ?? (user as JwtPayload).sub;
    }

    @Patch('branding')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update application branding and content management settings' })
    @ApiResponse({ status: 200, type: BrandingResponseDto })
    async updateBranding(
        @Body() dto: UpdateBrandingDto,
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
    ): Promise<BrandingResponseDto> {
        return this.systemService.updateBranding(dto, this.resolveActorId(user));
    }

    @Get('runtime-config')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:read')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Retrieve live runtime environment settings (secrets masked)' })
    @ApiResponse({ status: 200, description: 'Runtime settings returned' })
    async getRuntimeConfig(): Promise<RuntimeSettingView[]> {
        return this.runtimeConfig.getAllMasked();
    }

    @Get('runtime-config/:key/reveal')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:read')
    @Throttle({ default: { limit: 15, ttl: 60_000 } })
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Reveal a single runtime secret value (requires recent step-up verification)' })
    @ApiResponse({ status: 200, description: 'Decrypted runtime secret returned' })
    @ApiResponse({ status: 403, description: 'Forbidden - step-up verification required or insufficient permissions' })
    async revealRuntimeSecret(
        @Param('key') key: string,
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
        @Req() req: Request,
    ): Promise<{ key: string; value: string }> {
        const actorId = this.resolveActorId(user);
        await this.stepUp?.assertVerified(actorId);
        const result = await this.runtimeConfig.revealSecret(key);
        const { ip } = extractClientContext(req);
        void this.auditService.log({
            actorId,
            action: 'system.runtime_config.secret_revealed',
            entity: 'runtime_settings',
            entityId: key,
            ipAddress: ip ?? null,
        });
        return result;
    }

    @Patch('runtime-config')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 20, ttl: 60_000 } })
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Update live runtime environment settings without restarting (requires step-up verification)' })
    @ApiResponse({ status: 200, description: 'Runtime settings updated and applied immediately' })
    @ApiResponse({ status: 403, description: 'Forbidden - step-up verification required or insufficient permissions' })
    async updateRuntimeConfig(
        @Body() dto: UpdateRuntimeConfigDto,
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
        @Req() req: Request,
    ): Promise<RuntimeSettingView[]> {
        const actorId = this.resolveActorId(user);
        await this.stepUp?.assertVerified(
            actorId,
            'Step-up verification required to modify runtime environment settings.',
        );
        const { settings, auditSummary } = await this.runtimeConfig.updateSettingsWithAudit(
            dto.settings,
            actorId,
        );
        const { ip } = extractClientContext(req);
        const oldNonSecret: Record<string, string | null> = {};
        const newNonSecret: Record<string, string | null> = {};
        for (const [k, diff] of Object.entries(auditSummary.changes)) {
            oldNonSecret[k] = diff.from;
            newNonSecret[k] = diff.to;
        }
        void this.auditService.log({
            actorId,
            action: 'system.runtime_config.updated',
            entity: 'runtime_settings',
            entityId: 'default',
            oldValue: oldNonSecret,
            newValue: {
                keys: auditSummary.changedKeys,
                secretKeysUpdated: auditSummary.secretKeysUpdated,
                resetKeys: auditSummary.resetKeys,
                changes: newNonSecret,
            },
            ipAddress: ip ?? null,
        });
        return settings;
    }

    @Post('runtime-config/test-mail')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Send a test email using the active live Mail/SMTP configuration' })
    async testMailConfig(@Body() dto: TestMailConfigDto): Promise<{ message: string }> {
        await this.mailService.send({
            to: dto.to,
            subject: 'AngkorGate Test Email',
            html: '<p>Your AngkorGate email / SMTP configuration is working!</p>',
            text: 'Your AngkorGate email / SMTP configuration is working!',
        });
        return { message: `Test email dispatched to ${dto.to}` };
    }

    @Post('runtime-config/test-sms')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Send a test SMS using the active live SMS configuration' })
    async testSmsConfig(@Body() dto: TestSmsConfigDto): Promise<{ message: string }> {
        await this.smsService.send(
            dto.to,
            'AngkorGate test SMS: your SMS gateway configuration is working!',
        );
        return { message: `Test SMS dispatched to ${dto.to}` };
    }

    @Post('runtime-config/test-telegram')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Send a test Telegram alert using the active live Login or System Changes bot' })
    async testTelegramConfig(@Body() dto: TestTelegramConfigDto): Promise<{ message: string }> {
        return this.telegramAlert.sendTestAlert(dto.channel);
    }

    @Get('kubernetes-secret')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:read')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Get masked Kubernetes Secret link status and detected cluster hints' })
    getKubernetesSecretLink() {
        return this.runtimeConfig.getKubernetesSecretLink();
    }

    @Post('kubernetes-secret/test')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Test & inspect a Kubernetes Secret link (requires step-up verification)' })
    async testKubernetesSecretLink(
        @Body() dto: SetupKubernetesSecretDto,
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
    ) {
        await this.stepUp?.assertVerified(
            this.resolveActorId(user),
            'Step-up verification required to test Kubernetes Secret links.',
        );
        return this.runtimeConfig.testKubernetesSecretLink(dto);
    }

    @Put('kubernetes-secret')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Persist Kubernetes Secret link and apply mapped runtime env keys (requires step-up verification)' })
    async saveKubernetesSecretLink(
        @Body() dto: SetupKubernetesSecretDto,
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
        @Req() req: Request,
    ) {
        const actorId = this.resolveActorId(user);
        await this.stepUp?.assertVerified(
            actorId,
            'Step-up verification required to modify Kubernetes Secret links.',
        );
        const result = await this.runtimeConfig.saveKubernetesSecretLink(dto);
        const { ip } = extractClientContext(req);
        void this.auditService.log({
            actorId,
            action: 'system.kubernetes_secret.updated',
            entity: 'runtime_settings',
            entityId: dto.secretName || 'kubernetes_secret',
            newValue: {
                enabled: dto.enabled,
                source: dto.source,
                secretName: dto.secretName,
                namespace: dto.namespace,
            },
            ipAddress: ip ?? null,
        });
        return result;
    }

    @Post('kubernetes-secret/sync')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Re-fetch the linked Kubernetes Secret and apply updated env keys live (requires step-up verification)' })
    async syncKubernetesSecretLink(
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
        @Req() req: Request,
    ) {
        const actorId = this.resolveActorId(user);
        await this.stepUp?.assertVerified(
            actorId,
            'Step-up verification required to sync Kubernetes Secret links.',
        );
        const result = await this.runtimeConfig.syncKubernetesSecretLink();
        const { ip } = extractClientContext(req);
        void this.auditService.log({
            actorId,
            action: 'system.kubernetes_secret.synced',
            entity: 'runtime_settings',
            entityId: result.link.secretName || 'kubernetes_secret',
            newValue: {
                source: result.link.source,
                secretName: result.link.secretName,
                linkedKeys: result.link.linkedKeys,
            },
            ipAddress: ip ?? null,
        });
        return result;
    }

    @Get('dev-outbox')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:read')
    @ApiBearerAuth()
    @ApiOperation({ summary: 'List captured console Email and SMS messages (Magic Links & OTPs)' })
    async getDevOutbox(
        @Query('channel') channel?: string,
    ): Promise<DevOutboxMessage[]> {
        const filter: DevOutboxChannel | undefined =
            channel === 'email' || channel === 'sms' ? channel : undefined;
        return this.devOutbox.list(filter);
    }

    @Delete('dev-outbox')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Clear captured console Email and SMS messages' })
    async clearDevOutbox(): Promise<{ cleared: true }> {
        this.devOutbox.clear();
        return { cleared: true };
    }

    @Get('maintenance')
    @ApiOperation({ summary: 'Retrieve current maintenance mode status' })
    async getMaintenanceMode(): Promise<{ maintenanceMode: boolean }> {
        return {
            maintenanceMode: this.runtimeConfig.getBoolean('MAINTENANCE_MODE', false),
        };
    }

    @Post('cache/purge')
    @UseGuards(AuthGuard('jwt'), PermissionsGuard, RolesGuard)
    @Roles('SUPER_ADMIN', 'ADMIN')
    @Permissions('app:write')
    @Throttle({ default: { limit: 10, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiBearerAuth()
    @ApiOperation({ summary: 'Purge all Redis and in-memory cache entries (requires step-up verification)' })
    @ApiResponse({ status: 200, description: 'Cache purged successfully' })
    async purgeCache(
        @CurrentUser() user: AuthenticatedUser | JwtPayload,
        @Req() req: Request,
    ): Promise<{ purged: true; provider: string }> {
        const actorId = this.resolveActorId(user);
        await this.stepUp?.assertVerified(
            actorId,
            'Step-up verification required to purge system cache.',
        );
        await this.cacheService?.reset();
        const status = this.cacheService?.getStatus();
        const { ip } = extractClientContext(req);
        void this.auditService.log({
            actorId,
            action: 'system.cache.purged',
            entity: 'cache',
            entityId: status?.provider ?? 'memory',
            newValue: { provider: status?.provider ?? 'memory' },
            ipAddress: ip ?? null,
        });
        return {
            purged: true,
            provider: status?.provider ?? 'memory',
        };
    }
}
