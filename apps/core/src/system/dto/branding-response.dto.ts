import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemConfig } from '../entities/system-config.entity';
import {
    DEFAULT_LOGIN_TEMPLATE,
    isValidLoginTemplate,
    LOGIN_TEMPLATE_IDS,
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    normalizeLogoSize,
    normalizeSidebarLogoSize,
    SIDEBAR_LOGO_SIZE_MAX,
    SIDEBAR_LOGO_SIZE_MIN,
    type LoginTemplateId,
} from '../branding.constants';
import type { LoginCustomizationMap } from '../login-customization';

export class BrandingResponseDto {
    @ApiProperty({ description: 'Application display name', example: 'AngkorGate' })
    appName: string;

    @ApiPropertyOptional({ description: 'Application tagline or subtitle' })
    appDescription?: string | null;

    @ApiPropertyOptional({ description: 'Application logo image URL or data URI' })
    logoUrl?: string | null;

    @ApiPropertyOptional({
        description: `Custom login logo size in pixels (${LOGO_SIZE_MIN}..${LOGO_SIZE_MAX}) or null when unset`,
        minimum: LOGO_SIZE_MIN,
        maximum: LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    logoSize?: number | null;

    @ApiPropertyOptional({
        description: `Custom sidebar & header logo size in pixels (${SIDEBAR_LOGO_SIZE_MIN}..${SIDEBAR_LOGO_SIZE_MAX}) or null when unset`,
        minimum: SIDEBAR_LOGO_SIZE_MIN,
        maximum: SIDEBAR_LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    sidebarLogoSize?: number | null;

    @ApiPropertyOptional({ description: 'Application favicon URL or data URI' })
    faviconUrl?: string | null;

    @ApiPropertyOptional({ description: 'Organization name' })
    organizationName?: string | null;

    @ApiPropertyOptional({ description: 'Support email' })
    supportEmail?: string | null;

    @ApiPropertyOptional({ description: 'Footer copyright or credit text' })
    footerText?: string | null;

    @ApiProperty({ description: 'Allowed role codes permitted to access the administrative dashboard', example: ['ADMIN'], isArray: true })
    allowedDashboardRoles: string[];

    @ApiProperty({ description: 'Whether global self-registration is enabled', default: true })
    allowSelfRegistration: boolean;

    @ApiProperty({ description: 'Whether email verification is required on global self-registration', default: true })
    requireEmailVerificationOnRegister: boolean;

    @ApiProperty({ description: 'Default role codes assigned on global self-registration', example: ['CUSTOMER'], isArray: true })
    defaultRegisterRoles: string[];

    @ApiProperty({ description: 'Whether ERP & HR modules are enabled in the console', default: true })
    enableErpHrModules: boolean;

    @ApiProperty({ description: 'Per-section role allowlist for console sidebar visibility', example: {} })
    sidebarGroupRoles: Record<string, string[]>;

    @ApiProperty({
        description: 'Active login page template identifier',
        enum: LOGIN_TEMPLATE_IDS,
        default: DEFAULT_LOGIN_TEMPLATE,
        example: DEFAULT_LOGIN_TEMPLATE,
    })
    loginTemplate: LoginTemplateId;

    @ApiPropertyOptional({
        description: 'Per-template Drag-and-Drop page customization map keyed by LoginTemplateId',
        nullable: true,
        example: null,
    })
    loginCustomization?: LoginCustomizationMap | null;

    static fromEntity(config: SystemConfig): BrandingResponseDto {
        return {
            appName: config.appName,
            appDescription: config.appDescription ?? null,
            logoUrl: config.logoUrl ?? null,
            logoSize: normalizeLogoSize(config.logoSize),
            sidebarLogoSize: normalizeSidebarLogoSize(config.sidebarLogoSize),
            faviconUrl: config.faviconUrl ?? null,
            organizationName: config.organizationName ?? null,
            supportEmail: config.supportEmail ?? null,
            footerText: config.footerText ?? null,
            allowedDashboardRoles: (config.allowedDashboardRoles && config.allowedDashboardRoles.length > 0)
                ? config.allowedDashboardRoles
                : ['ADMIN'],
            allowSelfRegistration: config.allowSelfRegistration ?? true,
            requireEmailVerificationOnRegister: config.requireEmailVerificationOnRegister ?? true,
            defaultRegisterRoles: (config.defaultRegisterRoles && config.defaultRegisterRoles.length > 0)
                ? config.defaultRegisterRoles
                : ['CUSTOMER'],
            enableErpHrModules: config.enableErpHrModules ?? true,
            sidebarGroupRoles: config.sidebarGroupRoles ?? {},
            loginTemplate: isValidLoginTemplate(config.loginTemplate)
                ? config.loginTemplate
                : DEFAULT_LOGIN_TEMPLATE,
            loginCustomization: config.loginCustomization ?? null,
        };
    }
}
